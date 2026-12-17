// The tab-authority family's shared test environment: what admission probes instead of the
// machine's own agent CLI, and how the per-test profile folder is removed.
import { readdir, rm } from 'node:fs/promises'
import { writeFileSync } from 'node:fs'
import { join, sep } from 'node:path'
import type { createStore } from '../../../persistence/persistence-test-harness'
import { initOrcaProfilePaths } from '../../../orca-profiles/profile-storage-paths'

/** A chat's admission probes the machine's own CLI through the persisted system PATH, which a
 *  clean runner has no agent in. Both OpenCode names answer from this stub inside `root` instead,
 *  whose version clears the release floor, so admission follows the production route without a
 *  machine install (`agentCmdOverrides` wins over PATH resolution). */
function stubChatAgentLaunch(profile: ReturnType<typeof createStore>, root: string): void {
  const windows = process.platform === 'win32'
  const file = join(root, windows ? 'stub-opencode.cmd' : 'stub-opencode')
  writeFileSync(
    file,
    windows ? '@echo off\r\necho 2.4.1\r\n' : '#!/bin/sh\necho 2.4.1\n',
    windows ? {} : { mode: 0o755 }
  )
  profile.updateSettings({ agentCmdOverrides: { opencode: file, opencode2: file } })
}

/** The env every rig profile in this family runs under: profile paths initialized, and admission's
 *  CLI probe answered by the stub. */
export function prepareAuthorityProfileEnv(
  profile: ReturnType<typeof createStore>,
  root: string
): void {
  initOrcaProfilePaths()
  stubChatAgentLaunch(profile, root)
}

/** CI's slower disk (and real-time AV scanning freshly written SQLite files) can hold a profile
 *  folder well past `rm`'s default 5×100 ms retry budget — the diagnostic below caught
 *  orchestration.db/-wal still locked five seconds in. Retry up to ~30 s, and when the budget runs
 *  out, name the files still held so the failure says what leaked instead of only that the folder
 *  was busy. */
export async function removeDirectory(folder: string): Promise<void> {
  try {
    await rm(folder, { recursive: true, force: true, maxRetries: 60, retryDelay: 500 })
  } catch (error) {
    const held: string[] = []
    const walk = async (dir: string): Promise<void> => {
      const entries = await readdir(dir, { withFileTypes: true }).catch(() => null)
      if (!entries) {
        held.push(dir)
        return
      }
      for (const entry of entries) {
        const path = join(dir, entry.name)
        await (entry.isDirectory()
          ? walk(path)
          : rm(path, { force: true }).catch(() => held.push(path)))
      }
      await rm(dir, { force: true, recursive: true }).catch(() => held.push(`${dir}${sep}`))
    }
    await walk(folder)
    throw new Error(
      `test profile folder ${folder} still held after retries by: ${held.join(', ')}`,
      { cause: error }
    )
  }
}
