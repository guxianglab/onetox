import { readOrcaChromiumProcessPids } from './orca-chromium-process-pids'
import { setProcessTreeKillGate } from '@orca/process-host/process-tree-kill-gate'

/** Refusal forbids only the PID-based tree walk; callers must still kill the root through its handle. */
export function admitSelfInitiatedTreeKill(target: { pid: number; scope: string }): boolean {
  if (target.scope !== 'win-taskkill-tree') {
    return true
  }
  const ownChromiumPids = readOrcaChromiumProcessPids()
  // Windows PID reuse can target Chromium; fail closed when metrics are unreadable (#10680).
  return !(
    ownChromiumPids === null ||
    target.pid === process.pid ||
    ownChromiumPids.has(target.pid)
  )
}

/** Shared kill sites cannot import main; install the same guard through their hook. */
export function installMainProcessTreeKillGate(): void {
  setProcessTreeKillGate((kill) => admitSelfInitiatedTreeKill(kill))
}
