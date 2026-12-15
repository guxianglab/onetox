import { promises } from 'node:fs'

// Windows keeps a directory undeletable while any handle inside it is open: a killed child's
// lingering working directory, a scanner's transient read, a database finalizer racing the
// teardown. Such locks clear on their own within seconds. Node's rm retries these codes on
// Windows through maxRetries, which Bun's fs ignores, so the bounded wait is spelled out here.
// Cleanup hygiene only: every assertion keeps its own semantics.
const RETRIED_CODES = new Set(['EBUSY', 'ENOTEMPTY', 'EPERM'])
const ATTEMPTS = 24
const WAIT_MS = 250

type Remove = (path: string, options: { recursive: true; force?: boolean }) => Promise<void>

/** Remove a directory tree, waiting out Windows lock codes instead of failing the cleanup. */
export async function rmWithLockRetries(
  path: string,
  {
    rm = promises.rm.bind(promises),
    force = true
  }: {
    /** Defaults to the real fs; pass `process.getBuiltinModule('fs').promises.rm` from a harness
     *  that must keep working while a suite mocks the fs module. */
    rm?: Remove
    force?: boolean
  } = {}
): Promise<void> {
  if (process.platform !== 'win32') {
    await rm(path, { recursive: true, force })
    return
  }
  for (let attempt = 1; ; attempt += 1) {
    try {
      await rm(path, { recursive: true, force })
      return
    } catch (error) {
      // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: Bun/node reject unknown lock codes with a bare ErrnoException-shaped error.
      const code = (error as NodeJS.ErrnoException).code
      if (attempt >= ATTEMPTS || code === undefined || !RETRIED_CODES.has(code)) {
        throw error
      }
      await new Promise((resolve) => setTimeout(resolve, WAIT_MS))
    }
  }
}
