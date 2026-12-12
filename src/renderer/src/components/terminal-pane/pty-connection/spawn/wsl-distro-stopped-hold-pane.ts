import { takeRecentWorkspaceSwitchWake } from '@/lib/workspace/activation/workspace-switch-user-act'
import type { ConnectPanePtySession } from '../connect-pane-pty-session'

/**
 * Whether a local restore may start a stopped WSL distro: only Start, or this pane's first mount
 * after the user's own switch to its workspace (once per switch, while recent). Anything else is
 * passive, so main holds it unless the distro runs. Never on a server, whose host decides.
 */
export function wslRestoreStartArgs(
  session: ConnectPanePtySession,
  userAct: boolean
): { wslPassiveRestore?: true } {
  if (
    session.runtimeEnvironmentId ||
    userAct ||
    takeRecentWorkspaceSwitchWake(session.deps.worktreeId, `pane-restore:${session.cacheKey}`)
  ) {
    return {}
  }
  return { wslPassiveRestore: true }
}
