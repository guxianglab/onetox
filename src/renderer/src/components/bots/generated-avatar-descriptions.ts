// The description that made a picture, kept in memory so its caption can show it.

/** Pictures made this session, newest last; a picture applied later finds its description here. */
const made = new Map<string, string>()
const MAX_MADE = 20
const MAX_SAVED = 100

export function rememberGeneratedPicture(png: string, description: string): void {
  made.delete(png)
  made.set(png, description)
  const oldest = made.keys().next()
  if (made.size > MAX_MADE && !oldest.done) {
    made.delete(oldest.value)
  }
}

/** The description that made this PNG, if it was generated this session. */
export function generatedPictureDescription(png: string | null | undefined): string | null {
  return png ? (made.get(png) ?? null) : null
}

type SavedPictureOwner = { id: string; hostId?: string | null; avatar: string | null }

function savedKey(owner: SavedPictureOwner): string | null {
  return owner.avatar ? `${owner.hostId ?? 'local'}|${owner.id}|${owner.avatar}` : null
}

// Captions kept by saved avatar key for this session.
const queued = new Map<string, string>()

/** The description saved with an avatar, read outside render. */
export function savedPictureDescription(owner: SavedPictureOwner): string | null {
  const key = savedKey(owner)
  if (!key) {
    return null
  }
  return queued.get(key) ?? null
}

/** After `png` is saved as the owner's avatar: keeps its description, when it was generated. A picture
 *  put back (Undo) brings the description saved with its earlier avatar as `known`; a generated picture
 *  saved later brings its own and `prefer: 'known'`, since this session's record of it may be gone. */
export function keepSavedPictureDescription(
  owner: SavedPictureOwner,
  png: string,
  known: string | null = null,
  { prefer = 'made' }: { prefer?: 'made' | 'known' } = {}
): void {
  const description =
    prefer === 'known'
      ? (known ?? generatedPictureDescription(png))
      : (generatedPictureDescription(png) ?? known)
  const key = savedKey(owner)
  if (!description || !key) {
    return
  }
  queued.delete(key)
  queued.set(key, description)
  const oldest = queued.keys().next()
  if (queued.size > MAX_SAVED && !oldest.done) {
    queued.delete(oldest.value)
  }
}

/** The description saved with the owner's current avatar, if it was generated. */
export function useSavedPictureDescription(owner: SavedPictureOwner): string | null {
  const key = savedKey(owner)
  return key ? (queued.get(key) ?? null) : null
}
