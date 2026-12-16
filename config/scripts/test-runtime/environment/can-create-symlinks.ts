import { mkdirSync, mkdtempSync, rmSync, symlinkSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

let capability: boolean | null = null

/** Whether this host can create directory symlinks: unprivileged Windows accounts cannot, and
 *  a scenario that rides one would die on the symlink call before reaching any assertion. */
export function canCreateSymlinks(): boolean {
  capability ??= (() => {
    if (process.platform !== 'win32') {
      return true
    }
    const base = mkdtempSync(join(tmpdir(), 'orca-symlink-probe-'))
    try {
      const target = join(base, 'target')
      mkdirSync(target)
      symlinkSync(target, join(base, 'link'), 'dir')
      return true
    } catch {
      return false
    } finally {
      rmSync(base, { recursive: true, force: true })
    }
  })()
  return capability
}
