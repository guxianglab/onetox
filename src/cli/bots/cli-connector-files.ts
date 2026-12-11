// Generic file, upload, and text helpers shared by CLI connector and file commands.
import { randomUUID } from 'node:crypto'
import { openAsBlob } from 'node:fs'
import { open, stat } from 'node:fs/promises'
import { basename, extname } from 'node:path'
import type { ConnectorActionArgs } from '../../shared/connector-action-contract'
import { readTextOrFileFlag } from '../arguments/command-body-input'
import { resolveCallerFilePath } from '../arguments/caller-file-path'
import type { HandlerContext } from '../dispatch/dispatch'
import { getWslCallerDistro } from '../hosts/wsl-caller-distro'
import { RuntimeClientError } from '../runtime/connection/types'

export { saveDownload, type DownloadedFile } from './cli-connector-download'

export const TEXT_FILE =
  'Pass multiline text as a file with --text-file <path> (- reads stdin), not a heredoc.'

export type LocalFile = { path: string; name: string; size: number }

type RefView = { ref: string; label: string }
type MessageFile = { id: string; name: string; type?: string; size?: number }

export type ActionResult = {
  target?: RefView
  notices?: string[]
  queued?: true
  url?: string
  note?: string
  messages?: (RefView & {
    author: string
    app?: true
    text: string
    at: number
    url?: string
    files?: MessageFile[]
  })[]
  download?: MessageFile & { data?: string; url?: string; ticket?: string }
  upload?: { url: string }
  before?: string
  matches?: (RefView & { text?: string })[]
  access?: {
    member: boolean
    canRead: boolean
    canPost: boolean
    howToJoin?: string
    joined?: true
  }
}

type Fetch = typeof fetch
type MessageFileReader = (path: string, cwd: string) => Promise<string>

export function refuseForwardedShell(): void {
  if (process.env.ORCA_CLI_CWD && !getWslCallerDistro()) {
    throw new RuntimeClientError(
      'invalid_environment',
      "This shell forwards orca to another machine, whose files this command can't reach. Run it from a shell on the machine that has them."
    )
  }
}

export function readMessageText(
  flags: HandlerContext['flags'],
  cwd: string,
  required: true
): Promise<string>
export function readMessageText(
  flags: HandlerContext['flags'],
  cwd: string,
  required: boolean,
  readFileInput?: MessageFileReader
): Promise<string | undefined>
export async function readMessageText(
  flags: HandlerContext['flags'],
  cwd: string,
  required: boolean,
  readFileInput?: MessageFileReader
): Promise<string | undefined> {
  const text = await readTextOrFileFlag(flags, cwd, 'text', required, readFileInput)
  if (text !== undefined && !text.trim()) {
    throw new RuntimeClientError('invalid_argument', 'The text is empty.')
  }
  return text
}

export async function localFile(cwd: string, path: string): Promise<LocalFile> {
  refuseForwardedShell()
  const file = resolveCallerFilePath(path, cwd)
  const found = await stat(file).catch((error: unknown) => {
    throw error instanceof Error && 'code' in error && error.code === 'ENOENT'
      ? new RuntimeClientError('invalid_argument', `${path} doesn't exist.`)
      : error
  })
  if (!found.isFile()) {
    throw new RuntimeClientError('invalid_argument', `${basename(file)} isn't a file.`)
  }
  return { path: file, name: basename(file), size: found.size }
}

export const uploadArgs = (file: LocalFile): Pick<ConnectorActionArgs, 'upload' | 'stage'> => ({
  upload: { name: file.name, size: file.size },
  stage: true
})

const UPLOAD_FAILED = (name: string) =>
  new RuntimeClientError(
    'upload_failed',
    `The target didn't take ${name}; nothing was posted. Try again in a moment.`
  )

const UPLOAD_CONTENT_TYPES: Readonly<Record<string, string>> = {
  '.html': 'text/html',
  '.htm': 'text/html'
}

export async function uploadFile(
  url: string,
  file: LocalFile,
  request: Fetch = (input, init) => fetch(input, init)
): Promise<void> {
  const type = UPLOAD_CONTENT_TYPES[extname(file.name).toLowerCase()]
  const blob = await openAsBlob(file.path, type ? { type } : undefined)
  if (blob.size !== file.size) {
    throw new RuntimeClientError(
      'invalid_argument',
      `${file.name} changed while it was being sent; nothing was posted. Send it again.`
    )
  }
  let response: Response
  try {
    response = await request(url, { method: 'POST', body: blob })
  } catch {
    throw UPLOAD_FAILED(file.name)
  }
  await response.body?.cancel().catch(() => {})
  if (!response.ok) {
    throw UPLOAD_FAILED(file.name)
  }
}

export async function attachedFile(
  cwd: string,
  path: string,
  limit: { maxBytes: number; verb: string }
): Promise<{ name: string; data: string }> {
  const file = await localFile(cwd, path)
  const handle = await open(file.path, 'r')
  try {
    const buffer = Buffer.alloc(limit.maxBytes + 1)
    let length = 0
    while (length < buffer.length) {
      const { bytesRead } = await handle.read(buffer, length, buffer.length - length)
      if (bytesRead === 0) {
        break
      }
      length += bytesRead
    }
    if (length > limit.maxBytes) {
      throw new RuntimeClientError(
        'invalid_argument',
        `${file.name} is too large; ${limit.verb} takes up to ${Math.floor(limit.maxBytes / 1024)} KB.`
      )
    }
    return { name: file.name, data: buffer.subarray(0, length).toString('base64') }
  } finally {
    await handle.close()
  }
}

export const newPostId = (): string => randomUUID()
