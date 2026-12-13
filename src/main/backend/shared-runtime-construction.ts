import { join } from 'node:path'
import type { AgentHookServer } from '../agent-hooks/server/agent-hook-server'
import { agentHookRuntimeDeps } from '../agent-hooks/runtime/agent-hook-runtime-deps'
import { getLocalPtyProvider } from '../ipc/pty/provider/registry'
import { dropUnhostedClientBrowserTabs } from '../runtime/browser/client-pages/client-hosted-browser-tab-records'
import type { RuntimeConstructionDependencies } from '../runtime/construction/runtime-construction-dependencies'
import type { RuntimeStore } from '../runtime/construction/runtime-store-contract'
import { OrcaRuntimeService } from '../runtime/orca-runtime'
import { AgentStatusObservedPaneIdentities } from '../runtime/terminal/identity/agent-status-observed-pane-identity'
import { installLarkHost } from '../lark/lark-host-install'
import type { InstalledLarkHost } from '../lark/lark-host-install'
import type { LarkHostService, LarkHostServiceDeps } from '../lark/lark-host-service'
import { runtimeConversationHost } from '../external-conversations/external-conversation-runtime-host'
import { getProfileUserDataPath } from '../orca-profiles/profile-storage-paths'
import { skillPackageDownloadOrigins } from '../skills/runtime-transfer/skill-client-mediated-transfer'
import type {
  RuntimeAccountsHostPort,
  RuntimeDesktopHostPorts,
  RuntimePairedEnvironmentsHostPort,
  RuntimePtyHostPort
} from './runtime-desktop-host-ports'

export type SharedRuntimeConstructionOptions = {
  store: RuntimeStore
  agentSessionClaimSigner?: RuntimeConstructionDependencies['agentSessionClaimSigner']
  agentHookServer: AgentHookServer
  /** Callers that buffer hook status before construction pass the same instance here. */
  observedPaneIdentities?: AgentStatusObservedPaneIdentities
  attestAgentHookCompatibilityAuthority?: boolean
  legacyStructuredSessionTabIds?: readonly string[]
  servedOrcaProfileId?: string
  skillTransactionRecovery?: Promise<unknown>
  workspaceSleepPlatform?: RuntimeConstructionDependencies['workspaceSleepPlatform']
  desktopHost?: RuntimeDesktopHostPorts
  accounts?: RuntimeAccountsHostPort
  pairedEnvironments?: RuntimePairedEnvironmentsHostPort
  ptyHost?: RuntimePtyHostPort
}

export type SharedRuntimeConstructionResult = {
  runtime: OrcaRuntimeService
  observedPaneIdentities: AgentStatusObservedPaneIdentities
  /** Stops the installed Feishu/Lark host on host shutdown; every host must register this on its
   *  cleanup chain so the instance, its switch listener and its connections do not outlive it. */
  stopLarkHost: () => void
}

export type SharedRuntimeHostAttachmentOptions = {
  desktopHost?: RuntimeDesktopHostPorts
  followSystemAppearance?: boolean
}

export function buildSharedRuntimeConstructionDeps(options: SharedRuntimeConstructionOptions): {
  deps: RuntimeConstructionDependencies
  observedPaneIdentities: AgentStatusObservedPaneIdentities
} {
  const { store, agentHookServer, desktopHost, accounts, pairedEnvironments, ptyHost } = options
  const observedPaneIdentities =
    options.observedPaneIdentities ?? new AgentStatusObservedPaneIdentities()
  const deps: RuntimeConstructionDependencies = {
    ...(options.legacyStructuredSessionTabIds !== undefined
      ? { legacyStructuredSessionTabIds: options.legacyStructuredSessionTabIds }
      : {}),
    ...(desktopHost?.getSetupTerminalTitle
      ? { getSetupTerminalTitle: desktopHost.getSetupTerminalTitle }
      : {}),
    ...agentHookRuntimeDeps(
      agentHookServer,
      observedPaneIdentities,
      () => store.getSettings?.() ?? {}
    ),
    ...accounts,
    ...(options.agentSessionClaimSigner
      ? { agentSessionClaimSigner: options.agentSessionClaimSigner }
      : {}),
    // Resolve lazily because daemon swaps replace the provider after construction.
    getLocalProvider: ptyHost?.getLocalProvider ?? (() => getLocalPtyProvider()),
    ...(ptyHost?.onPtyStopped ? { onPtyStopped: ptyHost.onPtyStopped } : {}),
    ...(desktopHost?.sendTerminalSideEffects
      ? { onTerminalSideEffects: desktopHost.sendTerminalSideEffects }
      : {}),
    // Headless hosts cannot promote into desktop windows unless a desktop host port says otherwise.
    getDesktopWindowStatus: desktopHost?.getDesktopWindowStatus ?? (() => 'blocked'),
    ...(options.servedOrcaProfileId !== undefined
      ? { servedOrcaProfileId: options.servedOrcaProfileId }
      : {}),
    ...(options.attestAgentHookCompatibilityAuthority
      ? {
          attestAgentHookCompatibilityAuthority: (candidate) =>
            agentHookServer.attestCompatibilityAuthority(candidate)
        }
      : {}),
    ...(ptyHost?.canRecoverPersistentLocalPtys
      ? { canRecoverPersistentLocalPtys: ptyHost.canRecoverPersistentLocalPtys }
      : {}),
    ...(ptyHost?.headlessTerminalScrollbackRows !== undefined
      ? { headlessTerminalScrollbackRows: ptyHost.headlessTerminalScrollbackRows }
      : {}),
    ...pairedEnvironments,
    ...(options.workspaceSleepPlatform
      ? { workspaceSleepPlatform: options.workspaceSleepPlatform }
      : {}),
    ...(options.skillTransactionRecovery !== undefined
      ? { skillTransactionRecovery: options.skillTransactionRecovery }
      : {})
  }
  return { deps, observedPaneIdentities }
}

/** Single plain-Node runtime constructor shared by Electron desktop and headless/backend hosts. */
export function createSharedOrcaRuntime(
  options: SharedRuntimeConstructionOptions
): SharedRuntimeConstructionResult {
  const { deps, observedPaneIdentities } = buildSharedRuntimeConstructionDeps(options)
  const runtime = new OrcaRuntimeService(options.store, deps)
  const larkHost = installSharedRuntimeLarkHost(runtime)
  return { runtime, observedPaneIdentities, stopLarkHost: () => larkHost.stop() }
}

/** Optional installLarkHost overrides. Production always gates on the real connector switch and
 *  loads the real service; tests pass doubles here so they can walk the installation function. */
export type SharedRuntimeLarkHostSeams = {
  isEnabled?: () => boolean
  loadService?: () => Promise<{
    LarkHostService: new (deps: LarkHostServiceDeps) => LarkHostService
  }>
}

/** The runtime's local Feishu/Lark host, installed on every host kind and dark until the cloud
 *  allowlist switch turns it on; `bots.lark.*` RPC answers through `runtime.larkHost`. The
 *  caller owns the returned installer's `stop`: it unwatches the switch subscription, clears
 *  `runtime.larkHost` and stops the service (listeners, WS, retries, state store), and both
 *  production hosts register it on their shutdown cleanup chains. */
export function installSharedRuntimeLarkHost(
  runtime: OrcaRuntimeService,
  seams?: SharedRuntimeLarkHostSeams
): InstalledLarkHost {
  return installLarkHost({
    deps: {
      userDataPath: getProfileUserDataPath(),
      getBots: () => runtime.bots.list(),
      seam: () => runtime.getExternalConversationSeam(),
      host: () => runtimeConversationHost(runtime),
      onOwnerPaired: async (botId, appId, ownerOpenId) => {
        await runtime.bots
          .update(botId, (saved) => ({
            larkApps: (saved.larkApps ?? []).map((entry) =>
              entry.appId === appId ? { ...entry, ownerOpenId } : entry
            )
          }))
          .catch(() => undefined)
      }
    },
    onInstance: (service) => {
      runtime.larkHost = service
    },
    ...(seams?.isEnabled ? { isEnabled: seams.isEnabled } : {}),
    ...(seams?.loadService ? { loadService: seams.loadService } : {})
  })
}

export function bindSharedRuntimeAgentHooks(
  runtime: OrcaRuntimeService,
  agentHookServer: AgentHookServer,
  observedPaneIdentities: AgentStatusObservedPaneIdentities
): void {
  agentHookServer.setCliWriterExecutionMatcher(observedPaneIdentities, runtime)
  agentHookServer.setClaudePermissionHolds(runtime.terminalWorkerApprovals)
}

/** Rehydrates browser state and attaches optional desktop browser and appearance ports. */
export function attachSharedRuntimeHostPorts(
  runtime: OrcaRuntimeService,
  options: SharedRuntimeHostAttachmentOptions
): void {
  // Rehydrate before clients attach so restarted runtimes can return their owned pages.
  runtime.rehydrateClientHostedBrowserPages()
  dropUnhostedClientBrowserTabs(runtime)
  options.desktopHost?.attachBrowserHost?.(runtime)
  if (options.followSystemAppearance && options.desktopHost?.systemAppearance) {
    const { prefersDark, onUpdated } = options.desktopHost.systemAppearance
    runtime.followSystemAppearance(prefersDark, (changed) => {
      onUpdated(changed)
    })
  }
}

export function configureSharedBotShareClient(
  runtime: OrcaRuntimeService,
  options: { userDataPath: string; isPackaged: boolean }
): void {
  const { userDataPath, isPackaged } = options
  runtime.setBotShareClient(
    async () =>
      (await import('../bots/sharing/bot-share-client')).BotShareClient.forProfile(userDataPath),
    {
      temporaryRoot: join(userDataPath, 'bot-share-downloads'),
      allowedOrigins: skillPackageDownloadOrigins(!isPackaged),
      requireHttps: isPackaged
    }
  )
}
