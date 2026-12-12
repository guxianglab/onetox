import { ipcMain } from 'electron'
import type { IpcHandleRegistrar } from '../lazy-ipc-handle-group'
import type { Store } from '../../persistence/loading-store/store'
import { runPreflightCheck } from '../../preflight/agent-detection'
import { detectRemoteWindowsTerminalCapabilities } from './preflight-remote-windows-terminal-capabilities'
import {
  assertAgentDetectionHostRunning,
  detectAgentsOnHost,
  refreshAgentsOnHost,
  type AgentDetectionHost
} from '../../preflight/workspace-agent-detection'
import type { PreflightStatus } from '../../preflight/agent-detection'
import type { PreflightRuntimeContext } from './preflight-runtime-target'
import type { RemoteWindowsTerminalCapabilities } from './preflight-remote-windows-terminal-capabilities'

import { agentCommandOverrideDetectionOptions } from '../../preflight/installed-agent-detection'

type AgentDetectionRequest = PreflightRuntimeContext & { enabledOnly?: boolean }
function runPreflightAct<T>(act: () => Promise<T>): Promise<T> {
  return act()
}

export function registerPreflightHandlers(
  store?: Pick<Store, 'getSettings'>,
  ipc: IpcHandleRegistrar = ipcMain
): void {
  const detectionOptions = (args?: AgentDetectionRequest) => {
    if (!args?.enabledOnly) {
      // Overrides still apply: a configured CLI outside PATH must be listed in every inventory.
      return agentCommandOverrideDetectionOptions(store?.getSettings().agentCmdOverrides)
    }
    if (!store) {
      throw new Error('Agent detection settings unavailable')
    }
    const settings = store.getSettings()
    return {
      disabledTuiAgents: settings.disabledTuiAgents,
      agentCmdOverrides: settings.agentCmdOverrides
    }
  }
  ipc.handle(
    'preflight:check',
    async (
      _event,
      args?: PreflightRuntimeContext & { force?: boolean }
    ): Promise<PreflightStatus> => {
      return runPreflightAct(() => runPreflightCheck(args?.force))
    }
  )

  // Background and picker detection share the host preflight.
  ipc.handle(
    'preflight:detectAgents',
    async (_event, args?: AgentDetectionRequest) =>
      runPreflightAct(async () => {
        const host: AgentDetectionHost = { kind: 'local', context: args }
        await assertAgentDetectionHostRunning(host)
        return detectAgentsOnHost(host, detectionOptions(args))
      })
  )

  ipc.handle(
    'preflight:refreshAgents',
    async (_event, args?: AgentDetectionRequest & { userInitiated?: boolean }) =>
      runPreflightAct(async () => {
        const host: AgentDetectionHost = { kind: 'local', context: args }
        await assertAgentDetectionHostRunning(host)
        return refreshAgentsOnHost(host, detectionOptions(args), args?.userInitiated)
      })
  )

  ipc.handle(
    'preflight:detectRemoteAgents',
    async (_event, args: { connectionId: string }): Promise<string[]> =>
      detectAgentsOnHost({ kind: 'ssh', connectionId: args.connectionId })
  )

  ipc.handle(
    'preflight:detectRemoteWindowsTerminalCapabilities',
    async (_event, args: { connectionId: string }): Promise<RemoteWindowsTerminalCapabilities> => {
      return detectRemoteWindowsTerminalCapabilities(args)
    }
  )
}
