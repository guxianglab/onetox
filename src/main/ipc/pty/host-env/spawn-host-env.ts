import type { AgentProviderSessionMetadata } from '../../../../shared/agent-session/lifecycle/agent-session-resume'
import { getAppEnvironment } from '../../../../shared/app-lifecycle/app-environment'
import type { GlobalSettings } from '../../../../shared/settings/global-settings-types'
import { stampRuntimeSourceEnv } from '../../../../shared/remote-runtime/host-catalog/runtime-source-env'
import type { TuiAgent } from '../../../../shared/agent-launch/catalog/tui-agent'
import { isTuiAgent } from '../../../../shared/agent-launch/catalog/tui-agent-config'
import { isAgentStatusHooksEnabled } from '../../../../shared/agent-hook-listener/configuration/agent-status-hooks-setting'
import type { CodexSessionResumePreparation } from '../../../codex/history/resume/codex-session-resume-home'
import { isSafePtySessionId } from '../../../daemon/sessions/pty-session-id'
import type { IPtyProvider } from '../../../providers/pty/provider-contract'
import { getRuntimeSourceStamp } from '../../../runtime/hosts/platform-probe/host-descriptor'
import type { OrcaRuntimeService } from '../../../runtime/orca-runtime'
import { buildPtyHostEnv } from './assembly'
import { detectBareShellPluginAgentsOnPath } from '../../../agent-hooks/installation/bare-shell-plugin-agent-presence'
import type {
  CodexResumeLaunch,
  PrepareCodexResumeHomeArgs,
  PreparedCodexResumeHome
} from './codex-resume'
import { promoteAgentTeamsShimPath } from './path'
import type { GetSelectedCodexHomePath } from './types'
import { clearProviderPtyState } from '../provider/state-cleanup'

export type PtySpawnCodexResumeDeps = {
  prepareCodexResumeHome: (args: PrepareCodexResumeHomeArgs) => PreparedCodexResumeHome | null
  resolveCodexResumeLaunch: (
    command: string | undefined,
    prepared: PreparedCodexResumeHome
  ) => Promise<CodexResumeLaunch>
  noCodexResumeLaunch: (command: string | undefined) => CodexResumeLaunch
  reconcileSharedRuntimeResumeHome: (
    resumeHome: Extract<CodexSessionResumePreparation, { outcome: 'resume' }>,
    resolveCurrent: () => string | null | Promise<string | null>
  ) => Promise<string>
  stripSequencedStartupResumeArgv: <T extends Record<string, string> | undefined>(
    env: T,
    launch: CodexResumeLaunch
  ) => T
}

export type PtySpawnHostEnv = {
  codexResumeLaunch: CodexResumeLaunch
  launchCommand: string | undefined
  /** Environment before host injection; window commits report this snapshot. */
  baseEnv: Record<string, string> | undefined
  env: Record<string, string> | undefined
  selectedCodexHomePath: string | null
  codexResumeHomeSelected: boolean
  skipCodexHomeEnv: boolean
  stripInheritedOrcaCodexHome: boolean
}

type PtySpawnHostEnvArgs = {
  launchAgent: TuiAgent | undefined
  command: string | undefined
  resumeProviderSession: AgentProviderSessionMetadata | undefined
  /** The lane's spawn env before Orca's host env. */
  env: Record<string, string> | undefined
  cwd: string | undefined
  shellOverride: string | undefined
  expectedWslDistro: string | null
  codexSelectionTarget: unknown
  /** An adopted stable pane launches nothing, so it gets no launch prep. */
  preAdopted: boolean
  isDaemonHostSpawn: boolean
  sessionId: string | undefined
  /** Only a launch whose caller named no session waits on a managed Codex login. */
  callerNamedSession: boolean
  /** A failed env build sweeps per-PTY state only for an id this request minted. */
  mintedSessionId: boolean
  /** An account-switch restart resumes onto the selected account; only the window has one. */
  resumeOnSelectedAccount: boolean
  /** Host accepts empty IDs without host env; window rejects them. */
  emptySessionIdSkipsHostEnv: boolean
  /** A restore no user act asked for (#35813): its prep must not start a stopped WSL distro. */
  wslPassiveRestore?: boolean
  requestedAgentTeamsPath: string | undefined
  provider: IPtyProvider
  deps: PtySpawnCodexResumeDeps & {
    runtime?: OrcaRuntimeService
    getSettings?: () => GlobalSettings | undefined
    getSelectedCodexHomePath?: GetSelectedCodexHomePath
  }
  mark?: (phase: string) => void
}

export async function resolvePtySpawnHostEnv(args: PtySpawnHostEnvArgs): Promise<PtySpawnHostEnv> {
  const { deps } = args
  // Codex-managed homes are gone: launches keep the caller's command and inherit no managed home.
  const codexResumeLaunch = deps.noCodexResumeLaunch(args.preAdopted ? undefined : args.command)
  const baseEnv = args.env
  const hostEnv: PtySpawnHostEnv = {
    codexResumeLaunch,
    launchCommand: codexResumeLaunch.command,
    baseEnv,
    env: baseEnv,
    selectedCodexHomePath: null,
    codexResumeHomeSelected: false,
    skipCodexHomeEnv: false,
    stripInheritedOrcaCodexHome: false
  }
  const sessionId = args.sessionId
  if (
    !args.isDaemonHostSpawn ||
    args.preAdopted ||
    (args.emptySessionIdSkipsHostEnv && !sessionId)
  ) {
    return hostEnv
  }
  if (sessionId === undefined) {
    // Daemon spawns require an ID before environment preparation.
    throw new Error('Invariant violation: daemon spawn without sessionId')
  }
  // Session IDs reach filesystem paths; reject traversal before any writes.
  if (!isSafePtySessionId(sessionId, getAppEnvironment().getPath('userData'))) {
    throw new Error('Invalid PTY session id')
  }
  // Preserve caller environment for reused renderer/split requests.
  const env = { ...baseEnv }
  try {
    const ptySettings = args.isDaemonHostSpawn ? deps.getSettings?.() : undefined
    const agentStatusHooksEnabled = isAgentStatusHooksEnabled(ptySettings)
    const agentsOnPath = agentStatusHooksEnabled
      ? await detectBareShellPluginAgentsOnPath(ptySettings)
      : undefined
    buildPtyHostEnv(sessionId, env, {
      isPackaged: getAppEnvironment().isPackaged(),
      resourcesPath: process.resourcesPath,
      userDataPath: getAppEnvironment().getPath('userData'),
      selectedCodexHomePath: hostEnv.selectedCodexHomePath,
      skipCodexHomeEnv: hostEnv.skipCodexHomeEnv,
      launchCommand: codexResumeLaunch.command,
      launchAgent: isTuiAgent(args.launchAgent) ? args.launchAgent : undefined,
      shellPath: args.shellOverride,
      agentStatusHooksEnabled,
      agentsOnPath,
      disabledTuiAgents: ptySettings?.disabledTuiAgents,
      networkProxySettings: ptySettings,
      routeBrowserOpensToClient: deps.runtime?.shouldRelayTerminalBrowserOpens?.(),
      deferGitConfigGuardToDaemon:
        args.provider.supportsGitCredentialGuardHost?.(sessionId) === true
    })
    stampRuntimeSourceEnv(
      env,
      getRuntimeSourceStamp(deps.runtime, getAppEnvironment().getPath('userData'))
    )
    promoteAgentTeamsShimPath(env, args.requestedAgentTeamsPath)
  } catch (err) {
    // Host prep creates hook/extension state; only this request's minted ID is safe to sweep.
    if (args.mintedSessionId) {
      clearProviderPtyState(sessionId)
    }
    throw err
  }
  return { ...hostEnv, env }
}
