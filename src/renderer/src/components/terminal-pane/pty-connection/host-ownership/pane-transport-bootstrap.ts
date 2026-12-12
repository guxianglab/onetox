import { useAppStore } from '@/store/index'
import { ambiguousWorkspaceOwnerMessage } from '@/lib/workspace/ownership/duplicate-paired-servers'
import { createIpcPtyTransport } from '../../pty-transport/ipc/pty-transport'
import { createRemoteRuntimePtyTransport } from '../../pty-transport/remote-runtime/remote-runtime-pty-transport'
import { toAgentLaunchPreferences } from '../../../../../../shared/agent-launch/choices/agent-launch-preferences'
import { createUnresolvedOwnerPtyTransport } from '../../pty-transport/host-ownership/unresolved-owner-pty-transport'
import { recordTerminalTabParkedOnUnresolvedHost } from '@/components/terminal-pane/mounting/parked-terminal-host-hydration'
import { buildPaneTransportOptions } from '../pane-transport-options'
import type { ConnectPanePtySession } from '../connect-pane-pty-session'
import { installPanePredictiveEcho } from '../predictive-echo/pane-predictive-echo-controller'

export function installPaneTransport(session: ConnectPanePtySession): void {
  session.terminalTheme = session.pane.terminal.options.theme
  session.terminalColorQueryReplies = session.terminalTheme
    ? { foreground: session.terminalTheme.foreground, background: session.terminalTheme.background }
    : undefined
  const launchAgent = session.paneStartup?.launchAgent
  session.agentLaunchPreferences = launchAgent
    ? toAgentLaunchPreferences(session.paneStartup?.sessionOptions, launchAgent)
    : undefined
  session.transportOptions = buildPaneTransportOptions(session)
  if (session.connectionOwnerHydrating) {
    // Register unresolved-host panes for repo-change remount so hydration cannot leave an inert blank terminal.
    recordTerminalTabParkedOnUnresolvedHost(session.deps.worktreeId, session.deps.tabId)
  }
  session.transport =
    session.terminalOwnerUnresolved || session.connectionOwnerHydrating
      ? createUnresolvedOwnerPtyTransport(
          session.terminalOwnerUnresolved
            ? ambiguousWorkspaceOwnerMessage(useAppStore.getState(), session.deps.worktreeId)
            : 'Workspace host is still loading. Retry when the project finishes hydrating.'
        )
      : session.runtimeEnvironmentId
        ? createRemoteRuntimePtyTransport(session.runtimeEnvironmentId, session.transportOptions)
        : createIpcPtyTransport(session.transportOptions)
  installPanePredictiveEcho(session)
}
