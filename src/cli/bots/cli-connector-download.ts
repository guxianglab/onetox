// File download helpers shared by CLI connector and file commands.
import { open, unlink, type FileHandle } from 'node:fs/promises'
import { extname, resolve } from 'node:path'
import { escapeWindowsDeviceName } from '../../shared/browser/downloads/browser-download-filename'
import { resolveCallerFilePath } from '../arguments/caller-file-path'
import { toWslCallerPath } from '../hosts/wsl-caller-distro'
import { RuntimeClientError } from '../runtime/connection/types'

export type DownloadedFile = {
  id: string
  name: string
  size?: number
  url?: string
  ticket?: string
  data?: string
}

type Fetch = typeof fetch

const brokeOff = (name: string, written: number) =>
  new RuntimeClientError(
    'unavailable',
    `The download of ${name} broke off after ${written} bytes; nothing was saved. Try again in a moment.`
  )

const refuseExisting = (path: string) => (error: unknown) => {
  throw error instanceof Error && 'code' in error && error.code === 'EEXIST'
    ? new RuntimeClientError(
        'invalid_argument',
        `${path} already exists; pass --out with a new path.`
      )
    : error
}

async function openDownload(
  cwd: string,
  out: string | undefined,
  file: DownloadedFile
): Promise<{ path: string; handle: FileHandle }> {
  if (out !== undefined) {
    const path = resolveCallerFilePath(out, cwd)
    return { path, handle: await open(path, 'wx').catch(refuseExisting(path)) }
  }
  const safe = [...(file.name.split(/[/\\]/).pop() ?? '')]
    .map((char) => (char < ' ' || '<>:"|?*'.includes(char) ? '_' : char))
    .join('')
    .replace(/[. ]+$/, '')
  const name = escapeWindowsDeviceName(safe || file.id, process.platform)
  const ext = extname(name)
  const stem = name.slice(0, name.length - ext.length)
  for (let n = 1; ; n++) {
    const path = resolve(cwd, n === 1 ? name : `${stem}-${n}${ext}`)
    try {
      return { path, handle: await open(path, 'wx') }
    } catch (error) {
      if (!(error instanceof Error && 'code' in error && error.code === 'EEXIST')) {
        throw error
      }
    }
  }
}

const DownloadErrorSchema = (body: unknown): { error: string; message?: string } | null =>
  body && typeof body === 'object' && 'error' in body && typeof body.error === 'string'
    ? {
        error: body.error,
        ...('message' in body && typeof body.message === 'string' ? { message: body.message } : {})
      }
    : null

async function downloadRefusal(response: Response, name: string): Promise<RuntimeClientError> {
  const body = DownloadErrorSchema(await response.json().catch(() => null))
  if (body?.message) {
    return new RuntimeClientError(body.error, body.message)
  }
  return response.status === 401 || response.status === 403
    ? new RuntimeClientError(
        'download_expired',
        `The link to ${name} expired; run the download command again.`
      )
    : new RuntimeClientError(
        'unavailable',
        `Could not download ${name}; nothing was saved. Try again in a moment.`
      )
}

async function streamDownload(
  handle: FileHandle,
  file: DownloadedFile,
  link: { url: string; ticket: string },
  request: Fetch
): Promise<void> {
  let written = 0
  let expected: number | undefined = file.size
  for (;;) {
    const response = await request(link.url, {
      headers: {
        authorization: `Bearer ${link.ticket}`,
        ...(written > 0 ? { range: `bytes=${written}-` } : {})
      }
    }).catch(() => null)
    if (!response) {
      if (written > 0) {
        throw brokeOff(file.name, written)
      }
      throw new RuntimeClientError(
        'unavailable',
        "The server didn't answer; nothing was saved. Try again in a moment."
      )
    }
    if (!response.ok || !response.body) {
      throw await downloadRefusal(response, file.name)
    }
    if (written > 0 && response.status !== 206) {
      await response.body.cancel().catch(() => {})
      throw brokeOff(file.name, written)
    }
    const total = Number(response.headers.get('x-orca-file-size') ?? Number.NaN)
    if (Number.isSafeInteger(total)) {
      expected = total
    }
    const before = written
    let ended = false
    let writing = false
    try {
      for await (const chunk of response.body) {
        writing = true
        await handle.writeFile(chunk)
        writing = false
        written += chunk.length
      }
      ended = true
    } catch (error) {
      if (writing) {
        throw error
      }
    }
    if (ended && (expected === undefined || written >= expected)) {
      break
    }
    if (written === before) {
      throw brokeOff(file.name, written)
    }
  }
}

export async function saveDownload(
  cwd: string,
  out: string | undefined,
  file: DownloadedFile,
  request: Fetch = (input, init) => fetch(input, init)
): Promise<string> {
  const link = file.url && file.ticket ? { url: file.url, ticket: file.ticket } : undefined
  if (file.data === undefined && !link) {
    throw new RuntimeClientError(
      'cloud_lacks_direct_files',
      'No file download link was provided; update and try again.'
    )
  }
  const { path, handle } = await openDownload(cwd, out, file)
  let saved = false
  try {
    if (file.data !== undefined) {
      await handle.writeFile(Buffer.from(file.data, 'base64'))
    } else if (link) {
      await streamDownload(handle, file, link, request)
    }
    saved = true
    return toWslCallerPath(path)
  } finally {
    await handle.close()
    if (!saved) {
      await unlink(path).catch(() => {})
    }
  }
}
