import { validateRasterImageDataUri } from '../../file-preview/image-data-uri'

export type RepoIconImageSource = 'upload' | 'file' | 'favicon' | 'github'

export type RepoIcon =
  | { type: 'lucide'; name: string }
  | { type: 'emoji'; emoji: string }
  /** One or two characters drawn on the project color, like an avatar monogram. */
  | { type: 'letters'; text: string }
  | { type: 'image'; src: string; source: RepoIconImageSource; label?: string }

export const MAX_REPO_ICON_UPLOAD_BYTES = 256 * 1024
export const MAX_REPO_ICON_DATA_URL_LENGTH = 400 * 1024

const LUCIDE_ICON_NAME_PATTERN = /^[A-Za-z][A-Za-z0-9]*$/
const isRepoIconImageSource = (value: string): value is RepoIconImageSource =>
  value === 'upload' || value === 'file' || value === 'favicon' || value === 'github'

export function faviconUrlFromWebsite(_rawUrl: string): string | null {
  // Enterprise hard-slim build: the Google S2 favicon service was removed; repository icons fall
  // back to the offline local set (lucide marks, monograms, uploads and files).
  return null
}

type GitHubAvatarSlug = { owner: string; repo: string; host?: string }

/** Same-name forks use the parent avatar; renamed forks keep their own identity. */
export function githubAvatarSlug(
  origin: GitHubAvatarSlug | null | undefined,
  upstream: GitHubAvatarSlug | null | undefined
): GitHubAvatarSlug | null {
  const renamedFork =
    origin && upstream && origin.repo.toLowerCase() !== upstream.repo.toLowerCase()
  return renamedFork ? origin : (upstream ?? origin ?? null)
}

export function githubAvatarIcon(_slug: GitHubAvatarSlug): RepoIcon {
  // Enterprise hard-slim build: no remote avatar fetch (github.com owner avatars); the offline
  // github mark stands in for the repository icon.
  return { type: 'lucide', name: 'github' }
}

function computeIsSupportedImageSrc(src: string, source: RepoIconImageSource): boolean {
  if (source === 'upload') {
    return (
      /^data:image\/png;base64,[A-Za-z0-9+/=\s]+$/i.test(src) &&
      validateRasterImageDataUri(src) !== null
    )
  }

  if (source === 'file') {
    return (
      /^data:image\/(?:png|webp);base64,[A-Za-z0-9+/=\s]+$/i.test(src) &&
      validateRasterImageDataUri(src) !== null
    )
  }

  let url: URL
  try {
    url = new URL(src)
  } catch {
    return false
  }
  if (url.protocol !== 'https:') {
    return false
  }

  if (source === 'github' || source === 'favicon') {
    // Enterprise hard-slim build: remote image sources (GitHub owner avatars, Google S2 favicons)
    // were removed; persisted icons of these kinds fall back to the offline local set.
    return false
  }

  return false
}

type ImageSrcVerdict = { src: unknown; source: unknown; supported: boolean }

/** Hydration reuses persisted icon objects; cache costly data-URI validation without retaining replaced icons.
 * Recheck src/source on hits to reject stale verdicts after in-place mutation. */
const imageSrcVerdicts = new WeakMap<object, ImageSrcVerdict>()

function isSupportedImageSrc(
  candidate: Record<string, unknown>,
  src: string,
  source: RepoIconImageSource
): boolean {
  const cached = imageSrcVerdicts.get(candidate)
  if (cached && cached.src === candidate.src && cached.source === candidate.source) {
    return cached.supported
  }
  const supported = computeIsSupportedImageSrc(src, source)
  imageSrcVerdicts.set(candidate, { src: candidate.src, source: candidate.source, supported })
  return supported
}

export const MAX_REPO_MONOGRAM_CHARACTERS = 2

/** Letters and digits only, at most two code points, so the mark stays legible at 16px. */
export function sanitizeRepoMonogramText(value: unknown): string | null {
  if (typeof value !== 'string') {
    return null
  }
  const characters = Array.from(value.trim()).filter((character) => /[\p{L}\p{N}]/u.test(character))
  return characters.length > 0 ? characters.slice(0, MAX_REPO_MONOGRAM_CHARACTERS).join('') : null
}

export function sanitizeRepoIcon(value: unknown): RepoIcon | null | undefined {
  if (value === undefined) {
    return undefined
  }
  if (value === null) {
    return null
  }
  if (!value || typeof value !== 'object') {
    return undefined
  }

  const candidate = value as Record<string, unknown>
  if (candidate.type === 'lucide') {
    const name = typeof candidate.name === 'string' ? candidate.name.trim() : ''
    if (!LUCIDE_ICON_NAME_PATTERN.test(name) || name.length > 40) {
      return undefined
    }
    return { type: 'lucide', name }
  }

  if (candidate.type === 'emoji') {
    const emoji = typeof candidate.emoji === 'string' ? candidate.emoji.trim() : ''
    if (!emoji || emoji.length > 16) {
      return undefined
    }
    return { type: 'emoji', emoji }
  }

  if (candidate.type === 'letters') {
    const text = sanitizeRepoMonogramText(candidate.text)
    return text ? { type: 'letters', text } : undefined
  }

  if (candidate.type === 'image') {
    const src = typeof candidate.src === 'string' ? candidate.src.trim() : ''
    const source = typeof candidate.source === 'string' ? candidate.source : ''
    if (!isRepoIconImageSource(source) || src.length > MAX_REPO_ICON_DATA_URL_LENGTH) {
      return undefined
    }
    if (!isSupportedImageSrc(candidate, src, source)) {
      return undefined
    }
    const label = typeof candidate.label === 'string' ? candidate.label.trim().slice(0, 80) : ''
    return {
      type: 'image',
      src,
      source: source as RepoIconImageSource,
      ...(label ? { label } : {})
    }
  }

  return undefined
}
