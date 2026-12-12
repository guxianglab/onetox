import type { AgentTransitionDetector } from '../../../agent-hooks/observations/agent-transition-detector'
import { agentHookServer } from '../../../agent-hooks/server/agent-hook-server'
import type { TeammateHomeBots } from '../records/agent-session-record-home-names'
import type { AgentSessionRecordStoreLocation } from '../records/agent-session-record-store-slot'
import {
  localAgentSessionRecordStoreLocation,
  startLocalAgentSessionRecordStoreOpen,
  type AgentSessionRecordStoreStartupOpen
} from '../records/local-agent-session-record-store-startup-open'
import { ensureStructuredAgentModelCatalogOwner } from '../model-catalog/structured-agent-model-catalog-wiring'
import type { StructuredAgentModelCatalogDeps } from './structured-agent-runtime-registration-types'
import { nativeChatShellEnvironmentPolicy } from '../../../../shared/native-chat/settings/native-chat-shell-environment'
import { resolveStructuredAgentCommandAsync } from '../../../native-chat/agent-launch/structured-agent-command-resolution'
import { structuredAgentConfiguredArgs } from '../../../native-chat/agent-launch/structured-agent-configured-args'
import { getProfileUserDataPath } from '../../../orca-profiles/profile-storage-paths'
import { isTuiAgent } from '../../../../shared/agent-launch/catalog/tui-agent-config'
import {
  structuredAgentLaunchEnv,
  type StructuredAgentLaunchEnvSettings
} from '../environment/structured-agent-launch-env'
import type { StructuredAgentId } from '../../../../shared/agent-session/lifecycle/provider-handles/agent-session-provider-handle'
import type { RuntimeWorkspaceCatalog } from '../../workspaces/catalog/workspace-catalog'
import type { OrcaRuntimeWithRefreshPtyWorktreeRecordsFromController } from '../../terminal/lifecycle/pty-worktree-refresh'
import type { RuntimeAccountController } from '../environment/runtime-account-controller'
import type { OrcaRuntimeWithPruneMobileSessionTabGroupLayout } from '../../session-lifecycle/projection/prune-mobile-session-tab-group-layout'
import type { OrcaRuntimeWithGetStructuredAgentSessionCreateSupport } from '../../session-tabs/chat/structured-session-create-support'
import type { AgentSessionRecord } from '../../../../shared/agent-session/lifecycle/agent-session-record'
import type { StructuredAgentSessionHostDeps } from '../../../native-chat/agent-session-wire/host/structured-agent-session-host-types'
import { OrcaRuntimeWithStartTuiIdleVisibleReadProbe } from '../../terminal/wait/terminal-wait-visible-probe'
import {
  hostShellEnvironment,
  hostShellEnvironmentRevision
} from '../environment/structured-agent-shell-environment'
import {
  usageLimitAccountSources,
  usageLimitAutoContinueSwitchDeps
} from './usage-limit-account-usage'
import type { AutomaticAccountSwitchProvider } from '../../../../shared/settings/host-owned-settings'
import { continuesAfterUsageLimit } from '../../../../shared/native-chat/settings/native-chat-usage-limit-auto-continue'
import { hostSleepKey } from '../../terminal/stop/worktree-terminal-sleep-key'
import type { AccountSwitchSettings } from '../../../providers/accounts/automatic-account-switch'
import type { AutomaticSwitchProvider } from '../../../providers/accounts/automatic-switch-adapter'
import {
  AutomaticPaneMover,
  type AutomaticPaneMoveDeps
} from '../../session-lifecycle/projection/automatic-pane-move'

type TabGroupLayout = OrcaRuntimeWithPruneMobileSessionTabGroupLayout
type CreateSupport = OrcaRuntimeWithGetStructuredAgentSessionCreateSupport

export abstract class RuntimeStructuredAgentHost extends OrcaRuntimeWithStartTuiIdleVisibleReadProbe {
  abstract readonly agentTransitions: Pick<AgentTransitionDetector, 'subscribe' | 'phaseOf'>
  private cachedAutomaticSwitch?: ReturnType<
    RuntimeStructuredAgentHost['buildAutomaticSwitchRuntime']
  >
  /** The bots every record-store open of this runtime titles teammates' Homes by. */
  protected readonly teammateHomeBots: TeammateHomeBots = () => this.store?.getBots?.() ?? []

  /** The local record store as every opener of this runtime opens it. */
  protected recordStoreLocation(): AgentSessionRecordStoreLocation {
    return localAgentSessionRecordStoreLocation(
      this.legacyStructuredSessionTabIds,
      this.teammateHomeBots
    )
  }

  /** Starts the saved-chat open early; the next startup restoration consumes this attempt. */
  beginStructuredAgentSessionStartupOpen(
    maintenanceAfter: Promise<void>,
    open?: AgentSessionRecordStoreStartupOpen
  ): void {
    this.structuredAgentSessionStartupOpen =
      open ?? startLocalAgentSessionRecordStoreOpen(this.recordStoreLocation(), maintenanceAfter)
  }

  /** Apply the host-owning desktop's account overlay to configured agent environment. */
  protected structuredAgentLaunchEnv(
    agent: StructuredAgentId,
    settings: Partial<StructuredAgentLaunchEnvSettings>
  ) {
    return structuredAgentLaunchEnv(agent, settings, this.accounts.hostLaunchEnvFor(agent))
  }

  protected structuredAgentCatalogDependencies(): StructuredAgentModelCatalogDeps {
    return {
      stateDirectory: getProfileUserDataPath(),
      // Resolve plain folder workspaces as well as git worktrees (using TaskFolder root for multi-repo workspaces).
      resolveWorkspacePath: async (workspaceId) => {
        const resolved = await this.resolveRuntimeFileTarget(`id:${workspaceId}`)
        return resolved.worktree.taskFolderRoot ?? resolved.worktree.path
      },
      resolveLaunchArgs: (agent) =>
        structuredAgentConfiguredArgs(agent, this.requireStore().getSettings()),
      resolveShellEnvironmentPolicy: () =>
        nativeChatShellEnvironmentPolicy(this.requireStore().getSettings()),
      resolveAgentLaunchEnv: (agent) =>
        isTuiAgent(agent)
          ? this.structuredAgentLaunchEnv(agent, this.requireStore().getSettings())
          : {},
      resolveAgentCommandSettings: () => this.requireStore().getSettings(),
      resolveAgentAccountHome: (agent) => this.resolveStructuredAgentAccountHome(agent, 'catalog')
    }
  }

  async structuredAgentModelCatalog() {
    return (await ensureStructuredAgentModelCatalogOwner(this.structuredAgentCatalogDependencies()))
      .modelCatalog
  }

  protected getAutomaticSwitchRuntime() {
    return (this.cachedAutomaticSwitch ??= this.buildAutomaticSwitchRuntime())
  }

  protected override retirePtyAgentLaunchAuthority(ptyId: string, confirmedExit?: boolean): void {
    this.cachedAutomaticSwitch?.paneMover.notePtyExited(ptyId)
    super.retirePtyAgentLaunchAuthority(ptyId, confirmedExit)
  }

  private buildAutomaticSwitchRuntime() {
    const settings = (): AccountSwitchSettings => this.requireStore().getSettings()
    const sources = usageLimitAccountSources({
      rateLimits: () => this.accounts.usageRateLimits(),
      settings,
      shellEnvironment: () => hostShellEnvironment(true),
      shellEnvironmentRevision: hostShellEnvironmentRevision,
      claudeLaunchEnv: (value) => this.structuredAgentLaunchEnv('claude', value)
    })
    const accountSources = sources
    const stateKey = (provider: AutomaticAccountSwitchProvider, now: number, extra = '') => {
      const activeCooldowns = Object.entries(settings().accountCooldowns?.[provider] ?? {})
        .filter(([, until]) => Number.isFinite(until) && until > now)
        .map(([key]) => key)
        .sort()
        .join(',')
      return `${accountSources.accountWitness(provider)}:${activeCooldowns}${extra}`
    }
    const paneMove: AutomaticPaneMoveDeps = {
      isSwitchingEnabled: () => settings().automaticAccountSwitching === true,
      continuesAfterUsageLimit: () => continuesAfterUsageLimit(settings()),
      beforeIdleMove: (paneKey) => this.terminalWorkerTurnStops.reportRestingPane(paneKey, true),
      phaseOf: (paneKey) => this.agentTransitions.phaseOf(paneKey),
      restartRefusalBeforeStop: (pty) => this.restartRefusalBeforeStop(pty),
      restartAgentPaneInPlace: (...args) => this.restartAgentPaneInPlace(...args)
    }
    const paneMover = new AutomaticPaneMover(paneMove)
    this.requireStore().onSettingsChanged?.((updates) => {
      if ('automaticAccountSwitching' in updates && updates.automaticAccountSwitching !== true) {
        paneMover.clearHolderSnapshots()
      }
    })
    // The Claude/Codex/Antigravity account switchers are gone; the runtime keeps the pane mover
    // and cooldown reads, and no adapter can ever match.
    return {
      adapters: new Map(),
      paneMover,
      accountSources,
      readCooldowns: (provider: AutomaticSwitchProvider) => settings().accountCooldowns?.[provider]
    }
  }

  /** Read the setting live so turning it off stops every pending automatic continuation. */
  protected usageLimitAutoContinueHostDeps(): StructuredAgentSessionHostDeps['usageLimitAutoContinue'] {
    const { adapters: automaticSwitchAdapters, accountSources } = this.getAutomaticSwitchRuntime()
    return {
      ...usageLimitAutoContinueSwitchDeps(
        () => this.requireStore().getSettings(),
        (patch) => this.requireStore().updateSettings?.(patch)
      ),
      isAccountSwitchingEnabled: () => true,
      subscribe: (changed) => this.requireStore().onSettingsChanged?.(changed) ?? (() => {}),
      isWorkspaceAsleep: (workspaceId, hostId) =>
        hostId === undefined
          ? this.isWorktreeTerminalSleepHeld(workspaceId)
          : this.terminalSleepStateByHostWorktree.has(hostSleepKey(hostId, workspaceId)),
      automaticSwitchAdapters,
      ...accountSources
    }
  }

  protected abstract listResolvedWorktreeSnapshot(
    ...args: Parameters<RuntimeWorkspaceCatalog['listResolvedWorktreeSnapshot']>
  ): ReturnType<RuntimeWorkspaceCatalog['listResolvedWorktreeSnapshot']>

  protected abstract refreshPtyWorktreeRecordsFromController(
    ...args: Parameters<
      OrcaRuntimeWithRefreshPtyWorktreeRecordsFromController['refreshPtyWorktreeRecordsFromController']
    >
  ): ReturnType<
    OrcaRuntimeWithRefreshPtyWorktreeRecordsFromController['refreshPtyWorktreeRecordsFromController']
  >

  protected abstract isWorktreeTerminalSleepHeld(workspaceId: string): boolean

  abstract notifyFolderWorkspaceChanged(): void

  abstract notifyBranchRenamed(repoId: string): void

  abstract notifyWorktreeFolderRenamed(
    repoId: string,
    oldWorktreeId: string,
    newWorktreeId: string
  ): void

  declare getCommitMessageAgentEnvironmentResolvers: RuntimeAccountController['getCommitMessageAgentEnvironment']
  abstract refreshStructuredConversationTabTitle(
    ...args: Parameters<TabGroupLayout['refreshStructuredConversationTabTitle']>
  ): ReturnType<TabGroupLayout['refreshStructuredConversationTabTitle']>
  abstract resolveStructuredAgentAccountHome(
    ...args: Parameters<CreateSupport['resolveStructuredAgentAccountHome']>
  ): ReturnType<CreateSupport['resolveStructuredAgentAccountHome']>
  abstract resolveStructuredAgentLaunchAccountHome(
    ...args: Parameters<CreateSupport['resolveStructuredAgentLaunchAccountHome']>
  ): ReturnType<CreateSupport['resolveStructuredAgentLaunchAccountHome']>
  abstract prepareStructuredAgentLaunchAccountHome(
    ...args: Parameters<CreateSupport['prepareStructuredAgentLaunchAccountHome']>
  ): ReturnType<CreateSupport['prepareStructuredAgentLaunchAccountHome']>
  protected abstract assertStructuredChatAcquireAdmissible(
    record: AgentSessionRecord
  ): Promise<void>
}
