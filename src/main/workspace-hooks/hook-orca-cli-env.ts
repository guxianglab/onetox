import { getAppEnvironment, hasAppEnvironment } from '../../shared/app-lifecycle/app-environment'
import { prependOrcaCliDirToChildPath } from '../cli/launchers/orca-cli-child-path'

// A hook isn't a pane: an OneTox started from an OneTox terminal must not lend that pane's identity.
const INHERITED_PANE_IDENTITY_KEYS = [
  'ORCA_TERMINAL_HANDLE',
  'ORCA_PANE_KEY',
  'ORCA_TAB_ID',
  'ORCA_AGENT_LAUNCH_TOKEN',
  'ORCA_WORKSPACE_ID',
  'ORCA_WORKTREE_ID'
] as const

/** Give an in-process hook this app's `orca` CLI, as terminals get it. */
export function applyHostHookOrcaCliEnv(env: Record<string, string | undefined>): void {
  for (const key of INHERITED_PANE_IDENTITY_KEYS) {
    delete env[key]
  }
  if (!hasAppEnvironment()) {
    return
  }
  const app = getAppEnvironment()
  const userDataPath = app.getPath('userData')
  const childEnv = Object.fromEntries(
    Object.entries(env).filter((entry): entry is [string, string] => entry[1] !== undefined)
  )
  childEnv.ORCA_USER_DATA_PATH = userDataPath
  prependOrcaCliDirToChildPath(childEnv, {
    isPackaged: app.isPackaged(),
    userDataPath,
    resourcesPath: process.resourcesPath ?? null
  })
  for (const key of Object.keys(env)) {
    if (!(key in childEnv)) {
      delete env[key]
    }
  }
  Object.assign(env, childEnv)
}
