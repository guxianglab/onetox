import { withTestRelayReach } from '../../../../shared/remote-runtime/pairing/runtime-relay-endpoint'
import { clearRelayDialHolds } from '../connections/runtime-environment-relay-link'
import { ipcMain } from 'electron'
import {
  bindPairedTeammateView,
  clearPairedTeammateViews
} from '../../../../shared/remote-runtime/pairing/paired-teammate-views'
import { onTeamSharingSwitched, teamSharingOn } from '../../../bots/team-share/team-sharing-switch'
import {
  callFromWindow,
  type RecordRuntimeEnvironmentAnswer,
  type WindowCallArgs
} from './runtime-environment-window-call'
import { manuallyDisconnectedResponse } from '../requests/runtime-environment-call-failure'
import { desktopChatCreationHistory } from '../../../runtime/client/navigation/desktop-chat-creation-history'
import {
  addEnvironmentFromPairingCode,
  listEnvironments,
  resolveEnvironment
} from '../../../../shared/remote-runtime/host-store/runtime-environment-store'
import {
  redactRuntimeEnvironment,
  type PublicKnownRuntimeEnvironment
} from '../../../../shared/remote-runtime/host-catalog/runtime-environments'
import type { RuntimeRpcResponse } from '../../../../shared/remote-runtime/rpc/runtime-rpc-envelope'
import type { RuntimeStatus } from '../../../../shared/remote-runtime/session-graph/runtime-session-contracts'
import { readSettingsWithRuntimeEnvironmentPreference } from '../catalog/runtime-environment-preference'
import { verifyAndAddRuntimeEnvironmentFromPairingCode } from '../pairing/runtime-environment-pairing-verification'
import { publishVerifiedPairing } from '../pairing/runtime-environment-verified-pairing-publish'
import { getRuntimeEnvironmentStatusSnapshots } from '../connections/runtime-environment-request-connections'
import {
  clearRuntimeEnvironmentManualDisconnect,
  isRuntimeEnvironmentManuallyDisconnected,
  markRuntimeEnvironmentManuallyDisconnected
} from './runtime-environment-manual-disconnect'
import {
  closeLegacySelectorTransport,
  registerRuntimeEnvironmentRemoveHandler,
  type ConnectivityHandlerOptions
} from './runtime-environment-remove-handler'
import {
  answerSharedHostFirst,
  sharedHostEndedAnswer
} from '../requests/runtime-environment-shared-hosts'
import {
  prepareSharedHostOutboundParams,
  scopeSharedHostWindowResponse
} from '../shared-host-folder-scope'
import { getRuntimeEnvironmentStatus } from '../status/runtime-environment-status-probe'
import {
  answerTeammateViewCall,
  answerTeammateViewStatus,
  isHostWindowDocument
} from '../teammate-view/teammate-view-channel'
import { isTeammateViewSelector } from '../../../bots/team-share/teammate-view-caller'
import { noteRuntimeEnvironmentConnectRequested } from '../pairing/runtime-environment-pairing-refusal-registry'
import { publicRuntimeEnvironmentWithHostKey } from '../catalog/runtime-environment-host-key'

let stopPairedTeammateViewSwitch: (() => void) | null = null

export function registerRuntimeEnvironmentConnectivityHandlers({
  store,
  getUserDataPath,
  invalidateTransport
}: ConnectivityHandlerOptions): void {
  stopPairedTeammateViewSwitch?.()
  stopPairedTeammateViewSwitch = onTeamSharingSwitched((on) => {
    if (!on) {
      clearPairedTeammateViews()
    }
  })
  ipcMain.handle('runtimeEnvironments:desktopCreatedChatIds', () =>
    desktopChatCreationHistory(getUserDataPath()).sessionIds()
  )
  ipcMain.handle('runtimeEnvironments:getStatusSnapshots', () =>
    getRuntimeEnvironmentStatusSnapshots()
  )
  ipcMain.handle('runtimeEnvironments:listRelayedWslHosts', () => [])
  ipcMain.handle('runtimeEnvironments:list', async () => {
    const environments = await listEnvironments(getUserDataPath())
    await readSettingsWithRuntimeEnvironmentPreference(store, getUserDataPath())
    return environments.map(publicRuntimeEnvironmentWithHostKey)
  })
  ipcMain.handle(
    'runtimeEnvironments:addFromPairingCode',
    async (
      _event,
      args: { name: string; pairingCode: string }
    ): Promise<{ environment: PublicKnownRuntimeEnvironment }> => {
      // An unverified code must not replace a working pairing.
      const environment = await addEnvironmentFromPairingCode(getUserDataPath(), {
        ...args,
        pairingCode: withTestRelayReach(args.pairingCode)
      })
      clearRuntimeEnvironmentManualDisconnect(environment.id)
      return { environment: redactRuntimeEnvironment(environment) }
    }
  )
  ipcMain.handle(
    'runtimeEnvironments:verifyAndAddFromPairingCode',
    async (_event, args: { name: string; pairingCode: string; allowLoopback?: boolean }) => {
      const result = await verifyAndAddRuntimeEnvironmentFromPairingCode(getUserDataPath(), args)
      if (result.ok) {
        await publishVerifiedPairing(
          getUserDataPath(),
          result,
          result.updatedExisting ? { invalidateTransport } : null
        )
      }
      return result
    }
  )
  ipcMain.handle(
    'runtimeEnvironments:bindTeammateView',
    (_event, args: { view: unknown; environmentId: unknown }) => {
      if (teamSharingOn()) {
        bindPairedTeammateView(args.view, args.environmentId)
      }
    }
  )
  ipcMain.handle('runtimeEnvironments:resolve', async (_event, args: { selector: string }) =>
    redactRuntimeEnvironment(await resolveEnvironment(getUserDataPath(), args.selector))
  )
  registerRuntimeEnvironmentRemoveHandler({ store, getUserDataPath, invalidateTransport })
  ipcMain.handle(
    'runtimeEnvironments:disconnect',
    async (
      _event,
      args: { selector: string }
    ): Promise<{ disconnected: PublicKnownRuntimeEnvironment }> => {
      const environment = await resolveEnvironment(getUserDataPath(), args.selector)
      markRuntimeEnvironmentManuallyDisconnected(environment.id)
      await invalidateTransport(environment.id)
      closeLegacySelectorTransport(args.selector, environment.id)
      return { disconnected: redactRuntimeEnvironment(environment) }
    }
  )
  ipcMain.handle(
    'runtimeEnvironments:connect',
    async (
      event,
      args: { selector: string; timeoutMs?: number }
    ): Promise<RuntimeRpcResponse<RuntimeStatus>> => {
      if (isTeammateViewSelector(args.selector)) {
        return answerTeammateViewStatus(args.selector, isHostWindowDocument(event))
      }
      // An ended share answers as one, before its host is resolved (it no longer resolves).
      const ended = await sharedHostEndedAnswer(args.selector, 'status.get')
      if (ended && !ended.ok) {
        return ended
      }
      const environment = await resolveEnvironment(getUserDataPath(), args.selector)
      clearRuntimeEnvironmentManualDisconnect(environment.id)
      noteRuntimeEnvironmentConnectRequested(environment.id)
      clearRelayDialHolds(environment.id)
      return getRuntimeEnvironmentStatus(getUserDataPath(), environment.id, args.timeoutMs, {
        reconnect: true
      })
    }
  )
}

export function registerRuntimeEnvironmentPassiveHandlers(
  getUserDataPath: () => string,
  readDesktopConnectorAccount: () => string | null = () => null,
  recordAnswer?: RecordRuntimeEnvironmentAnswer,
  settingsReader?: Parameters<typeof callFromWindow>[3]
): void {
  registerPassiveStatusHandler(getUserDataPath)
  registerPassiveCallHandler(
    getUserDataPath,
    readDesktopConnectorAccount,
    recordAnswer,
    settingsReader
  )
}

function registerPassiveStatusHandler(getUserDataPath: () => string): void {
  ipcMain.handle(
    'runtimeEnvironments:getStatus',
    async (
      event,
      args: { selector: string; timeoutMs?: number; observeOnly?: true; force?: true }
    ): Promise<RuntimeRpcResponse<RuntimeStatus>> => {
      if (isTeammateViewSelector(args.selector)) {
        return answerTeammateViewStatus(args.selector, isHostWindowDocument(event))
      }
      const ended = await sharedHostEndedAnswer(args.selector, 'status.get')
      if (ended && !ended.ok) {
        return ended
      }
      const environment = await resolveEnvironment(getUserDataPath(), args.selector)
      if (isRuntimeEnvironmentManuallyDisconnected(environment.id)) {
        return manuallyDisconnectedResponse(environment)
      }
      const response = await getRuntimeEnvironmentStatus(
        getUserDataPath(),
        environment.id,
        args.timeoutMs,
        { observeOnly: args.observeOnly, force: args.force }
      )
      if (isRuntimeEnvironmentManuallyDisconnected(environment.id)) {
        return manuallyDisconnectedResponse(environment)
      }
      return response
    }
  )
}

function registerPassiveCallHandler(
  getUserDataPath: () => string,
  readDesktopConnectorAccount: () => string | null,
  recordAnswer?: RecordRuntimeEnvironmentAnswer,
  settingsReader?: Parameters<typeof callFromWindow>[3]
): void {
  ipcMain.handle(
    'runtimeEnvironments:call',
    async (event, args: WindowCallArgs): Promise<RuntimeRpcResponse<unknown>> => {
      if (isTeammateViewSelector(args.selector)) {
        return answerTeammateViewCall(args, isHostWindowDocument(event))
      }
      // Un-scope before answerSharedHostFirst and main-side observers so held sends and records stay raw.
      const rawParams = prepareSharedHostOutboundParams(args.selector, args.method, args.params)
      // A shared agent's share answers first, before its host is resolved (an ended one isn't).
      const response = await answerSharedHostFirst(
        args.selector,
        args.method,
        rawParams,
        (method, params) =>
          callFromWindow(
            getUserDataPath,
            recordAnswer,
            { ...args, method, params },
            settingsReader,
            readDesktopConnectorAccount
          )
      )
      return scopeSharedHostWindowResponse(args.selector, args.method, response)
    }
  )
}
