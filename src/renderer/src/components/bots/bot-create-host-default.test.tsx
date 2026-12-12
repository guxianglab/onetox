// @vitest-environment happy-dom
import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { useAppStore } from '@/store'
import {
  LOCAL_EXECUTION_HOST_ID,
  toRuntimeExecutionHostId
} from '../../../../shared/execution-host/execution-host'
import { BOTS_CREATE_RUNTIME_CAPABILITY } from '../../../../shared/bot-runtime-capabilities'
import { useBotCreateHost } from './bot-create-hosts'

const hoisted = vi.hoisted(() => ({
  statuses: new Map<string, unknown>()
}))

vi.mock('@/runtime/rpc/calls/runtime-rpc-call', () => ({
  callRuntimeRpc: () => new Promise(() => {})
}))
vi.mock('@/store/slices/runtime-status/views/use-runtime-status-view', () => ({
  useRuntimeStatusByEnvironmentId: () => hoisted.statuses
}))
vi.mock('@/runtime/hosts/connections/runtime-host-connection-state', () => ({
  runtimeHostConnectionStateForEntry: (entry: unknown) => (entry ? 'connected' : 'disconnected')
}))

const SERVER = 'env-build-server'
const serverHostId = toRuntimeExecutionHostId(SERVER)
const connected = {
  status: { hostPlatform: 'linux', capabilities: [BOTS_CREATE_RUNTIME_CAPABILITY] }
}

function setDefault(settings: Record<string, unknown>): void {
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the hooks read only these settings
  useAppStore.setState({ settings: settings as never })
}

beforeEach(() => {
  vi.stubGlobal('api', {})
  hoisted.statuses = new Map([[SERVER, connected]])
  useAppStore.setState({
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: botCreateHosts reads only id and name here
    runtimeEnvironments: [
      {
        id: SERVER,
        name: 'Build server',
        endpoints: [],
        preferredEndpointId: null
      }
    ] as never
  })
  setDefault({ activeRuntimeEnvironmentId: SERVER })
})

afterEach(() => {
  useAppStore.setState(useAppStore.getInitialState(), true)
  vi.unstubAllGlobals()
})

it('starts a new bot on a connected default host', () => {
  const { result } = renderHook(() => useBotCreateHost(true))
  expect(result.current.host.hostId).toBe(serverHostId)
  expect(result.current.defaultUnavailable).toBeNull()
})

it('opens on this computer when the default host is offline, and says why', () => {
  hoisted.statuses = new Map()
  const { result } = renderHook(() => useBotCreateHost(true))
  expect(result.current.host.hostId).toBe(LOCAL_EXECUTION_HOST_ID)
  expect(result.current.defaultUnavailable).toMatchObject({
    hostId: serverHostId,
    blocked: 'offline'
  })
})

it('keeps this computer in a paired web window', () => {
  vi.stubGlobal('__ORCA_WEB_CLIENT__', true)
  const { result } = renderHook(() => useBotCreateHost(true))
  expect(result.current.host.hostId).toBe(LOCAL_EXECUTION_HOST_ID)
})

it('keeps an explicit starting host over the default one', () => {
  const { result } = renderHook(() => useBotCreateHost(true, undefined, LOCAL_EXECUTION_HOST_ID))
  expect(result.current.host.hostId).toBe(LOCAL_EXECUTION_HOST_ID)
})

it('does not move the dialog when the default host connects while it is open', () => {
  hoisted.statuses = new Map()
  const { result, rerender } = renderHook(() => useBotCreateHost(true))
  hoisted.statuses = new Map([[SERVER, connected]])
  rerender()
  expect(result.current.host.hostId).toBe(LOCAL_EXECUTION_HOST_ID)
})

it('goes back to the default host after the owner picks another and the dialog resets', () => {
  const { result } = renderHook(() => useBotCreateHost(true))
  expect(result.current.dirty).toBe(false)
  act(() => result.current.setHostId(LOCAL_EXECUTION_HOST_ID))
  expect(result.current.host.hostId).toBe(LOCAL_EXECUTION_HOST_ID)
  expect(result.current.dirty).toBe(true)
  act(() => result.current.reset())
  expect(result.current.host.hostId).toBe(serverHostId)
  expect(result.current.dirty).toBe(false)
})
