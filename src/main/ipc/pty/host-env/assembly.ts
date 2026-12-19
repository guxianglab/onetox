import { resolveSetupAgentSequenceLaunchCommand } from '../../../../shared/agent-launch/startup/setup-agent-sequencing'
import { applyTerminalGitCredentialPromptGuard } from '../../../../shared/shell/launch/terminal-git-credential-guard'
import { ensureOpenCodeStartupPromptForLaunch } from '../../../opencode/startup-prompts/opencode-startup-prompt-installer'
import { agentHookServer } from '../../../agent-hooks/server/agent-hook-server'
import { prependOrcaCliDirToChildPath } from '../../../cli/launchers/orca-cli-child-path'
import { appendManagedAgentDirsToChildPath } from '../../../managed-agent-cli/managed-agent-cli-registry'
import { resolveTerminalBrowserCommand } from './terminal-browser-command'
import { stripLegacyTerminalShimEnv } from '../../../pty/shell-startup/legacy-terminal-shim-dir'
import { mergePersistedWindowsPath } from '../../../pty/environment/windows-environment-path'
import { buildConfiguredProxyEnv } from '../../../../shared/network/network-proxy'
import type { BuildPtyHostEnvOptions } from './types'
import { AGENT_HOOK_RUNTIME_ENV_KEYS } from './spawn-env-keys'
import { applyManagedDataAccountEnvironment } from '../../../managed-data-accounts/launch-environment'
import { applyOpenCodeStatusPluginEnv, captureOpenCodeSourceConfig } from './opencode-config'
import { applyRemoteViewerClipboardEnv } from './remote-viewer-clipboard-env'

/** Mutate the host-local PTY environment; only local panes can reach these loopback endpoints and paths. */
export function buildPtyHostEnv(
  id: string,
  baseEnv: Record<string, string>,
  opts: BuildPtyHostEnvOptions
): Record<string, string> {
  mergePersistedWindowsPath(baseEnv)
  Object.assign(baseEnv, buildConfiguredProxyEnv(opts.networkProxySettings))

  const openCodeConfig = captureOpenCodeSourceConfig(baseEnv, opts.userDataPath)
  const launchCommandHint = resolveSetupAgentSequenceLaunchCommand(baseEnv, opts.launchCommand)
  applyManagedDataAccountEnvironment(baseEnv, { ...opts, launchCommand: launchCommandHint })

  // Unattended agents must fail instead of waiting on OS credential prompts.
  applyTerminalGitCredentialPromptGuard(baseEnv, {
    launchCommand: launchCommandHint,
    isUnattended: opts.launchAgent !== undefined,
    deferGitConfigGuardToHost: opts.deferGitConfigGuardToDaemon
  })

  applyOpenCodeStatusPluginEnv(id, baseEnv, openCodeConfig, opts, launchCommandHint)

  // Remove inherited hook coordinates before injecting the owning pane's receiver.
  for (const key of AGENT_HOOK_RUNTIME_ENV_KEYS) {
    delete baseEnv[key]
  }
  if (opts.agentStatusHooksEnabled) {
    Object.assign(baseEnv, agentHookServer.buildPtyEnv())
  }

  // An inherited managed-CLI path belongs to another launch.
  delete baseEnv.ORCA_WSL_CLI_DIR
  if (process.platform === 'win32') {
    for (const key of Object.keys(baseEnv)) {
      const normalized = key.toLowerCase()
      if (normalized === 'orca_user_data_path' || normalized === 'orca_cli_command') {
        delete baseEnv[key]
      }
    }
  } else {
    delete baseEnv.ORCA_CLI_COMMAND
  }
  // Always pin child terminals to this OneTox instance's userData and CLI launcher.
  baseEnv.ORCA_USER_DATA_PATH = opts.userDataPath
  const cliLauncher = prependOrcaCliDirToChildPath(baseEnv, {
    isPackaged: opts.isPackaged,
    userDataPath: opts.userDataPath,
    resourcesPath: opts.resourcesPath
  })
  if (cliLauncher) {
    baseEnv.ORCA_CLI_COMMAND = cliLauncher
  }
  appendManagedAgentDirsToChildPath(baseEnv)

  if (
    opts.routeBrowserOpensToClient === true &&
    baseEnv.BROWSER === undefined &&
    process.env.BROWSER === undefined
  ) {
    baseEnv.BROWSER = resolveTerminalBrowserCommand(cliLauncher)
  }
  // Browser-relayed headless hosts have their viewer on another machine.
  applyRemoteViewerClipboardEnv(baseEnv, {
    launchAgent: opts.launchAgent,
    viewerIsRemote: opts.routeBrowserOpensToClient === true
  })

  // Scrub after prepends: sparse daemon env may make them reread unsanitized ambient PATH.
  stripLegacyTerminalShimEnv(baseEnv, process.platform)

  ensureOpenCodeStartupPromptForLaunch(baseEnv)
  return baseEnv
}
