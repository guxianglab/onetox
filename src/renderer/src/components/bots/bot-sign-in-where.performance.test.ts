// @vitest-environment happy-dom
import { act, cleanup, renderHook } from '@testing-library/react'
import { afterEach, expect, it } from 'vitest'
import { useAppStore } from '@/store'
import {
  LOCAL_EXECUTION_HOST_ID,
  toRuntimeExecutionHostId,
  type ExecutionHostId
} from '../../../../shared/execution-host/execution-host'
import { useBotSignInWhere } from './bot-sign-in-where'

// Perf contract (#58036, fixed in #58116): every mounted bot setup screen subscribes this hook, and its
// selectors run on each app-store write. Unrelated writes must not read the host catalog, and while
// the sign-in line can't show (not owed) the catalog is never read.

const HOSTS = 5000

/** A large host catalog that counts how many of its entries selectors visit. */
function countedCatalog(): { catalog: never; visits: () => number } {
  const environments = Array.from({ length: HOSTS }, (_, index) => ({
    id: `server-${index}`,
    name: `Server ${index}`,
    endpoints: [],
    preferredEndpointId: null
  }))
  let visits = 0
  const catalog: unknown[] = []
  environments.forEach((environment, index) => {
    Object.defineProperty(catalog, index, {
      enumerable: true,
      get: () => {
        visits++
        return environment
      }
    })
  })
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the selectors read only id and name
  return { catalog: catalog as never, visits: () => visits }
}

/** Visits after the store has taken the catalog, so only the hook's reads count. */
function setCatalog(counted: { catalog: never; visits: () => number }): number {
  act(() => useAppStore.setState({ runtimeEnvironments: counted.catalog }))
  return counted.visits()
}

function unrelatedStoreWrites(count: number): void {
  for (let write = 0; write < count; write++) {
    act(() => useAppStore.setState({ rightSidebarWidth: 300 + write }))
  }
}

afterEach(() => {
  // Why: a hook left mounted would read the next test's catalog and hide its reads in the baseline.
  cleanup()
  useAppStore.setState(useAppStore.getInitialState(), true)
})

it('names a server bot from a large catalog without rescanning it per store write', () => {
  const counted = countedCatalog()
  const { visits } = counted
  setCatalog(counted)
  const hostId: ExecutionHostId = toRuntimeExecutionHostId(`server-${HOSTS - 1}`)
  const { result } = renderHook(() => useBotSignInWhere(hostId, 'Codex', true))
  expect(result.current).toBe(`Codex isn’t signed in on Server ${HOSTS - 1}.`)
  const afterMount = visits()
  unrelatedStoreWrites(50)
  expect(visits()).toBe(afterMount)
})

it('reads no host catalog while the sign-in line is not owed', () => {
  const counted = countedCatalog()
  const stored = setCatalog(counted)
  const local = renderHook(() => useBotSignInWhere(LOCAL_EXECUTION_HOST_ID, 'Claude', false))
  const remote = renderHook(() =>
    useBotSignInWhere(toRuntimeExecutionHostId('server-1'), 'Claude', false)
  )
  unrelatedStoreWrites(20)
  expect(local.result.current).toBeNull()
  expect(remote.result.current).toBeNull()
  expect(counted.visits()).toBe(stored)
})
