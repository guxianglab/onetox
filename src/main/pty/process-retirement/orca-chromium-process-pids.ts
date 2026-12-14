import { getAppEnvironment, hasAppEnvironment } from '../../../shared/app-lifecycle/app-environment'

function isElectronBrowserMain(): boolean {
  return process.type === 'browser'
}

/**
 * Guard Windows PID-based kills; callers still fall back to handle-based root termination on refusal.
 * Returns null when Chromium metrics cannot be read in Electron browser main so PID-based tree kills fail closed.
 * Daemon, CLI, and utility hosts (including ELECTRON_RUN_AS_NODE) have no Chromium metrics and return an empty set, relying on their own ancestry guards.
 */
export function readOrcaChromiumProcessPids(): ReadonlySet<number> | null {
  if (!hasAppEnvironment()) {
    return isElectronBrowserMain() ? null : new Set()
  }
  try {
    const metrics = getAppEnvironment().getAppMetrics()
    if (!Array.isArray(metrics)) {
      return null
    }
    const pids = metrics
      .map((metric) => metric.pid)
      .filter((pid) => Number.isInteger(pid) && pid > 0)
    // Electron browser main always includes itself; an empty list there means metrics are unavailable.
    if (isElectronBrowserMain() && pids.length === 0) {
      return null
    }
    return new Set(pids)
  } catch {
    return null
  }
}
