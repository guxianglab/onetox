// Enterprise hard-slim build: updates come only from ONETOX_BROWSER_EXTENSION_UPDATE_URL (an
// intranet Omaha-JSON service); without it no store update request is ever issued.
import { net } from 'electron'
import { randomUUID } from 'node:crypto'
import type { InstalledBrowserExtension } from '../../../../shared/browser/extensions/browser-extension-types'
import { isAllowedCrxDownloadUrl } from './browser-extension-webstore-download'

/** Chrome versions: up to four dot-separated integers; missing parts count as 0. */
export function compareExtensionVersions(a: string, b: string): number {
  const left = a.split('.').map((part) => Number.parseInt(part, 10) || 0)
  const right = b.split('.').map((part) => Number.parseInt(part, 10) || 0)
  for (let index = 0; index < Math.max(left.length, right.length); index++) {
    const difference = (left[index] ?? 0) - (right[index] ?? 0)
    if (difference !== 0) {
      return Math.sign(difference)
    }
  }
  return 0
}

export type BrowserExtensionUpdate = {
  extensionId: string
  version: string
  url: string
  sha256: string | undefined
  size: number | undefined
}

function updateCheckUrl(): string {
  return (process.env.ONETOX_BROWSER_EXTENSION_UPDATE_URL?.trim() ?? '').replace(/\/+$/, '')
}

const RESPONSE_PREFIX = ")]}'"

const record = (value: unknown): Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value)
    ? Object.fromEntries(Object.entries(value))
    : {}

function list(value: unknown): unknown[] {
  return Array.isArray(value) ? value : []
}

/** Newer versions offered for the installed extensions; anything malformed is skipped. */
export function parseOmahaUpdateResponse(
  text: string,
  installedVersions: ReadonlyMap<string, string>
): BrowserExtensionUpdate[] {
  const body = text.startsWith(RESPONSE_PREFIX) ? text.slice(RESPONSE_PREFIX.length) : text
  let parsed: unknown
  try {
    parsed = JSON.parse(body)
  } catch {
    return []
  }
  const updates: BrowserExtensionUpdate[] = []
  for (const app of list(record(record(parsed).response).app)) {
    const entry = record(app)
    const updateCheck = record(entry.updatecheck)
    const extensionId = entry.appid
    const installed =
      typeof extensionId === 'string' ? installedVersions.get(extensionId) : undefined
    const manifest = record(updateCheck.manifest)
    const pkg = record(list(record(manifest.packages).package)[0])
    const codebase = record(list(record(updateCheck.urls).url)[0]).codebase
    if (
      typeof extensionId !== 'string' ||
      installed === undefined ||
      updateCheck.status !== 'ok' ||
      typeof manifest.version !== 'string' ||
      typeof pkg.name !== 'string' ||
      typeof codebase !== 'string' ||
      compareExtensionVersions(manifest.version, installed) <= 0
    ) {
      continue
    }
    let url: string
    try {
      url = new URL(pkg.name, codebase).toString()
    } catch {
      continue
    }
    if (!isAllowedCrxDownloadUrl(url)) {
      continue
    }
    updates.push({
      extensionId,
      version: manifest.version,
      url,
      sha256: typeof pkg.hash_sha256 === 'string' ? pkg.hash_sha256 : undefined,
      size: typeof pkg.size === 'number' ? pkg.size : undefined
    })
  }
  return updates
}

const osPlatform =
  process.platform === 'win32' ? 'win' : process.platform === 'darwin' ? 'mac' : 'linux'

export async function fetchAvailableUpdates(
  extensions: InstalledBrowserExtension[]
): Promise<BrowserExtensionUpdate[]> {
  const checkUrl = updateCheckUrl()
  if (!checkUrl) {
    return []
  }
  const chromeVersion = process.versions.chrome
  const response = await net.fetch(checkUrl, {
    method: 'POST',
    credentials: 'omit',
    headers: {
      'content-type': 'application/json',
      'X-Goog-Update-Interactivity': 'bg',
      'X-Goog-Update-AppId': extensions.map((extension) => extension.id).join(','),
      'X-Goog-Update-Updater': `chromiumcrx-${chromeVersion}`
    },
    body: JSON.stringify({
      request: {
        '@updater': 'chromiumcrx',
        acceptformat: 'crx3',
        app: extensions.map((extension) => ({ appid: extension.id, updatecheck: {} })),
        os: { platform: osPlatform, arch: process.arch === 'ia32' ? 'x86' : process.arch },
        prodversion: chromeVersion,
        protocol: '3.1',
        requestid: `{${randomUUID()}}`,
        sessionid: `{${randomUUID()}}`
      }
    })
  })
  if (!response.ok) {
    throw new Error(`Update check failed (${response.status})`)
  }
  return parseOmahaUpdateResponse(
    await response.text(),
    new Map(extensions.map((extension) => [extension.id, extension.version]))
  )
}
