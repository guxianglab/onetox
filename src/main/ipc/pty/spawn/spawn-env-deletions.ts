import { getAppEnvironment } from '../../../../shared/app-lifecycle/app-environment'
import { getLegacyOpenCodeEnvKeysToDelete } from '../../../opencode/status-hooks/legacy-shared-config-dir'
import { LEGACY_TERMINAL_SHIM_REMOTE_ENV_KEYS } from '../../../pty/shell-startup/legacy-terminal-shim-dir'
import { PI_PROCESS_OWNER_ENV_KEYS } from '../../../pty/shell-startup/pi-process-owner-env'
import {
  mergePtyEnvDeletions,
  getInheritedAgentHookEnvKeysToDelete,
  getInheritedAgentSessionStampEnvKeysToDelete
} from '../host-env/pi-agent'
import { deleteRequestedEnvKeys } from '../host-env/path'
import {
  canonicalAgentSessionStampEnvKey,
  stripInheritedAgentSessionEnv
} from '../../../../shared/agent-launch/startup/parent-agent-session-env'

/** Carries deletions to provider-owned environments, including persistent older daemons. */
export function assemblePtySpawnEnvDeletions(input: {
  env: Record<string, string> | undefined
  callerEnvToDelete: string[] | undefined
  /** Window only: an Agent Teams refresh drops TERM_PROGRAM; host callers pre-merge their own. */
  agentTeamsEnvToDelete: readonly string[]
  isDaemonHostSpawn: boolean
  connectionId: string | null | undefined
}): { env: Record<string, string> | undefined; envToDelete: string[] } {
  const env = input.env ? { ...input.env } : undefined
  if (env) {
    stripInheritedAgentSessionEnv(env, { launchEnv: input.env })
  }
  const envToDelete =
    mergePtyEnvDeletions(
      input.callerEnvToDelete?.map((key) =>
        canonicalAgentSessionStampEnvKey(key, process.platform)
      ) ?? [],
      // Persistent daemons and older hosts must not resurrect a parent's agent ownership.
      PI_PROCESS_OWNER_ENV_KEYS,
      input.agentTeamsEnvToDelete,
      // Disable legacy hooks on old hosts while preserving ORCA_REAL pointers needed by Windows shims.
      input.isDaemonHostSpawn || input.connectionId ? LEGACY_TERMINAL_SHIM_REMOTE_ENV_KEYS : [],
      input.isDaemonHostSpawn ? getInheritedAgentHookEnvKeysToDelete(env) : [],
      // The daemon must judge its own inherited value; main may have a different config.
      !input.connectionId && !input.isDaemonHostSpawn
        ? getLegacyOpenCodeEnvKeysToDelete(env, getAppEnvironment().getPath('userData'))
        : [],
      // Local/relay providers also merge ambient env, so remove inherited session stamps on every path.
      getInheritedAgentSessionStampEnvKeysToDelete(env)
    ) ?? []
  deleteRequestedEnvKeys(env, envToDelete)
  return { env, envToDelete }
}
