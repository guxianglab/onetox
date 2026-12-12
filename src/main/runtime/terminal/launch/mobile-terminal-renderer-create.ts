import { homedir } from 'node:os'
import { OrcaRuntimeWithCreateMobileSessionTerminal } from './mobile-terminal-create'
import type { MobileTerminalCommandOptions, MobileTerminalCommand } from './mobile-terminal-startup'
import type { RuntimePtyWorktreeRecord } from '../records/runtime-terminal-state-records'
import type { TerminalWorkspaceLaunchScope } from '../../orchestration/terminal-authority/structured-sessions/runtime-legacy-worker-terminal-recovery-types'
import type { RuntimeMobileSessionCreateTerminalResult } from '../../../../shared/remote-runtime/session-graph/runtime-session-contracts'
import type { BuiltInWindowsTerminalShell } from '../../../../shared/shell/launch/windows-terminal-shell'
import { applyRemoteViewerLaunchEnv } from './remote-viewer-launch-env'
import { getRuntimeDesktopSurface } from '../../construction/runtime-desktop-surface'
import {
  MOBILE_TERMINAL_READY_FALLBACK_MS,
  MOBILE_TERMINAL_SURFACE_TIMEOUT_MS
} from '../view/terminal-surface-deadlines'
import { isClientDisconnectedError } from '../../client/runtime-client-disconnect'
import { anchorTabOfCreate, mainPlacedAfter } from './mobile-terminal-create-anchor'
import type {
  MobileTerminalCreateOptions,
  OwnedMobileTerminalCreateOptions
} from './mobile-terminal-create'
import { windowOwns } from '../../session-tabs/person/person-workspace-target'
import { resolveLocalLaunchScopeRuntime } from '../../../workspaces/execution-host/local-project-runtime-resolution'
import { listWindowsTerminalShellChoices } from '../../../../shared/shell/launch/windows-terminal-shell-choices'
import { isGitBashAvailableAsync } from '../../../pty/shell-startup/git-bash'
import { isFloatingWorkspaceSelector } from '../../../../shared/workspace/identity/floating-workspace-worktree'
import { FLOATING_TERMINAL_WORKTREE_ID } from '../../../../shared/workspace/identity/floating-workspace-id'

export abstract class OrcaRuntimeWithRunCreateMobileSessionTerminal extends OrcaRuntimeWithCreateMobileSessionTerminal {
  protected abstract resolveMobileSessionTerminalCommand(
    workspace: TerminalWorkspaceLaunchScope,
    opts: MobileTerminalCommandOptions
  ): Promise<MobileTerminalCommand>
  protected abstract createRuntimeOwnedMobileSessionTerminal(
    worktreeId: string,
    activate: boolean,
    afterTabId?: string,
    opts?: OwnedMobileTerminalCreateOptions
  ): Promise<RuntimeMobileSessionCreateTerminalResult>
  protected abstract captureReadyGraphEpoch(): number
  protected abstract getAvailableAuthoritativeWindowId(): number | null
  protected abstract ensurePtyBackedMobileSurfaceForRendererTab(
    worktreeId: string,
    tabId: string
  ): RuntimeMobileSessionCreateTerminalResult | null
  protected abstract waitForMobileTerminalSurface(
    worktreeId: string,
    parentTabId: string,
    options?: { timeoutMs?: number; requireReady?: boolean; signal?: AbortSignal }
  ): Promise<RuntimeMobileSessionCreateTerminalResult>
  protected abstract isReadyMobileTerminalSurface(
    surface: RuntimeMobileSessionCreateTerminalResult | null
  ): boolean
  protected abstract deliverPendingStartupCommandToBareRendererPty(
    worktreeId: string,
    tabId: string
  ): void
  protected abstract findMobileTerminalSurface(
    worktreeId: string,
    parentTabId: string,
    options?: { requireReady?: boolean }
  ): RuntimeMobileSessionCreateTerminalResult | null
  protected abstract findLiveRegisteredPtyForRendererTab(
    worktreeId: string,
    tabId: string
  ): RuntimePtyWorktreeRecord | null
  protected abstract hasLiveShellForRendererTab(worktreeId: string, tabId: string): boolean

  /** The Windows shells a client may offer for a new terminal here; empty off Windows and over SSH. */
  async listMobileSessionTerminalShellChoices(worktreeSelector: string) {
    const settings = this.store?.getSettings()
    if (process.platform !== 'win32') {
      return [] as BuiltInWindowsTerminalShell[]
    }
    const workspace: TerminalWorkspaceLaunchScope = isFloatingWorkspaceSelector(worktreeSelector)
      ? {
          id: FLOATING_TERMINAL_WORKTREE_ID,
          path: settings?.floatingTerminalCwd?.trim() || homedir(),
          connectionId: null,
          repo: null,
          folderWorkspace: null
        }
      : await this.resolveTerminalWorkspaceLaunchScope(worktreeSelector, undefined, {
          readOnly: true
        })
    if (workspace.connectionId) {
      return [] as BuiltInWindowsTerminalShell[]
    }
    const store = this.store
    const runtime = store ? resolveLocalLaunchScopeRuntime(store, workspace) : undefined
    return listWindowsTerminalShellChoices({
      defaultWindowsShell: settings?.terminalWindowsShell,
      gitBashAvailable: await isGitBashAvailableAsync(),
      wslAvailable: false,
      includeHostShells: runtime?.status !== 'repair-required'
    })
  }

  protected async runCreateMobileSessionTerminal(
    worktreeSelector: string,
    opts: MobileTerminalCreateOptions = {}
  ): Promise<RuntimeMobileSessionCreateTerminalResult> {
    const pairedCreate = Boolean(opts.clientNavigationId)
    const graphEpoch = this.captureReadyGraphEpoch()
    const workspace = await this.resolveTerminalWorkspaceLaunchScope(worktreeSelector, undefined, {
      wslUserAct: true
    })
    const worktreeId = workspace.id
    const list = opts.tabList ?? worktreeId
    const cwd = this.resolveWorkspaceTerminalStartupCwd(workspace, opts.cwd)
    const unifiedTabs = this.getWorkspaceSessionForWorktree(list)?.unifiedTabs?.[list] ?? []
    const requestedAfterTabId = opts.afterTabId
    const afterTabId =
      opts.clientNavigationId && opts.supportsSplitGroupPlacement === false
        ? undefined
        : requestedAfterTabId
    const afterDesktopTabId = anchorTabOfCreate(
      this.mobileSessionTabsByWorktree.get(list)?.tabs,
      requestedAfterTabId,
      afterTabId !== undefined
    )
    const startupCommand = applyRemoteViewerLaunchEnv(
      await this.resolveMobileSessionTerminalCommand(workspace, opts),
      opts.terminalImageViewerSupported
    )
    this.assertStableReadyGraph(graphEpoch)
    if (opts.signal?.aborted) {
      throw new Error('client_disconnected')
    }
    const windowId = windowOwns(list) ? this.getAvailableAuthoritativeWindowId() : null
    if (windowId === null) {
      return await this.createRuntimeOwnedMobileSessionTerminal(
        list,
        opts.activate !== false,
        afterTabId,
        {
          wslUserAct: true,
          command: startupCommand.command,
          ...(opts.shellOverride ? { shellOverride: opts.shellOverride } : {}),
          cwd,
          env: startupCommand.env,
          envToDelete: startupCommand.envToDelete,
          startupCommandDelivery: startupCommand.startupCommandDelivery,
          launchAgent: startupCommand.launchAgent,
          ...(opts.trustWorktreeId ? { trustWorktreeId: opts.trustWorktreeId } : {}),
          viewMode: opts.viewMode,
          targetGroupId: opts.targetGroupId,
          ...mainPlacedAfter(
            () =>
              requestedAfterTabId
                ? unifiedTabs.find(
                    (tab) =>
                      tab.id === requestedAfterTabId ||
                      (tab.contentType !== 'terminal' && tab.entityId === requestedAfterTabId)
                  )?.id
                : undefined,
            afterDesktopTabId
          ),
          supportsSplitGroupPlacement: opts.supportsSplitGroupPlacement,
          launchConfig: startupCommand.launchConfig,
          launchRuntime: startupCommand.launchRuntime,
          signal: opts.signal
        }
      )
    }
    const desktop = getRuntimeDesktopSurface()
    if (!desktop.hasLiveRenderer(windowId)) {
      throw new Error('runtime_unavailable')
    }
    const releasePublicationThrottle = pairedCreate
      ? (desktop.holdRendererPublication?.(windowId) ?? (() => {}))
      : () => {}
    try {
      const response = await desktop.requestRenderer<{
        requestId: string
        tabId?: string
        title?: string
        error?: string
      }>(windowId, {
        channel: 'terminal:requestTabCreate',
        replyChannel: 'terminal:tabCreateReply',
        timeoutMs: 10_000,
        timeoutMessage: 'Terminal creation timed out',
        signal: opts.signal,
        abortMessage: 'client_disconnected',
        payload: {
          worktreeId,
          afterTabId: afterDesktopTabId,
          targetGroupId: opts.targetGroupId,
          command: startupCommand.command,
          ...(opts.shellOverride ? { shellOverride: opts.shellOverride } : {}),
          cwd,
          ...(startupCommand.env ? { env: startupCommand.env } : {}),
          ...(startupCommand.envToDelete ? { envToDelete: startupCommand.envToDelete } : {}),
          ...(startupCommand.launchConfig ? { launchConfig: startupCommand.launchConfig } : {}),
          ...(startupCommand.launchAgent ? { launchAgent: startupCommand.launchAgent } : {}),
          ...(opts.trustWorktreeId ? { trustWorktreeId: opts.trustWorktreeId } : {}),
          ...(opts.viewMode ? { viewMode: opts.viewMode } : {}),
          startupCommandDelivery: startupCommand.startupCommandDelivery,
          source: 'runtime-session',
          activate: opts.activate
        }
      })
      if (response.error) {
        throw new Error(response.error)
      }
      const reply = { tabId: response.tabId!, title: response.title ?? '' }
      if (opts.activate !== false) {
        this.notifier?.focusTerminal(reply.tabId, worktreeId, null)
      }
      const pendingCreateKey = `${worktreeId}::${reply.tabId}`
      this.pendingMobileTerminalCreatesByKey.set(pendingCreateKey, {
        activate: opts.activate !== false,
        paired: pairedCreate,
        selectIfNoActiveTab: true,
        ...(startupCommand.command ? { startupCommand: startupCommand.command } : {}),
        ...(opts.viewMode ? { viewMode: opts.viewMode } : {})
      })
      try {
        this.ensurePtyBackedMobileSurfaceForRendererTab(worktreeId, reply.tabId)
        const surface = await this.waitForMobileTerminalSurface(worktreeId, reply.tabId, {
          timeoutMs: MOBILE_TERMINAL_SURFACE_TIMEOUT_MS,
          signal: opts.signal
        })
        if (this.isReadyMobileTerminalSurface(surface)) {
          this.deliverPendingStartupCommandToBareRendererPty(worktreeId, reply.tabId)
          return surface
        }
        const readySurface = await this.waitForMobileTerminalSurface(worktreeId, reply.tabId, {
          timeoutMs: MOBILE_TERMINAL_READY_FALLBACK_MS,
          requireReady: true,
          signal: opts.signal
        }).catch(() => null)
        if (readySurface) {
          this.deliverPendingStartupCommandToBareRendererPty(worktreeId, reply.tabId)
          return readySurface
        }
        if (opts.signal?.aborted) {
          throw new Error('client_disconnected')
        }
        const pendingSurface = this.findMobileTerminalSurface(worktreeId, reply.tabId)
        if (!pendingSurface) {
          throw new Error('Timed out waiting for terminal surface after creation')
        }
        return await this.createRuntimeOwnedMobileSessionTerminal(
          worktreeId,
          opts.activate !== false,
          afterTabId,
          {
            wslUserAct: true,
            command: startupCommand.command,
            ...(opts.shellOverride ? { shellOverride: opts.shellOverride } : {}),
            cwd,
            env: startupCommand.env,
            envToDelete: startupCommand.envToDelete,
            startupCommandDelivery: startupCommand.startupCommandDelivery,
            identity: { tabId: pendingSurface.tab.parentTabId, leafId: pendingSurface.tab.leafId },
            launchAgent: startupCommand.launchAgent,
            ...(opts.trustWorktreeId ? { trustWorktreeId: opts.trustWorktreeId } : {}),
            viewMode: opts.viewMode,
            targetGroupId: opts.targetGroupId,
            supportsSplitGroupPlacement: opts.supportsSplitGroupPlacement,
            launchConfig: startupCommand.launchConfig,
            launchRuntime: startupCommand.launchRuntime,
            signal: opts.signal
          }
        )
      } catch (error) {
        if (this.findLiveRegisteredPtyForRendererTab(worktreeId, reply.tabId)) {
          const rescued = this.ensurePtyBackedMobileSurfaceForRendererTab(worktreeId, reply.tabId)
          if (rescued) {
            this.deliverPendingStartupCommandToBareRendererPty(worktreeId, reply.tabId)
            return rescued
          }
        }
        if (
          isClientDisconnectedError(error) ||
          this.hasLiveShellForRendererTab(worktreeId, reply.tabId)
        ) {
          throw error
        }
        this.notifier?.closeTerminal(reply.tabId, worktreeId)
        throw error
      } finally {
        this.pendingMobileTerminalCreatesByKey.delete(pendingCreateKey)
      }
    } finally {
      releasePublicationThrottle()
    }
  }
}
