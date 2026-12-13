// Review acceptance: a legacy SSH repo must be refused routing, never executed on this machine.
import { describe, expect, it } from 'vitest'
import {
  getRepoExecutionHostId,
  toSshExecutionHostId
} from '../../shared/execution-host/execution-host'
import {
  requireReachableFilesystemRoute,
  requireReachableGitRoute,
  requireReachableGitRouteForLegacyConnectionId
} from './execution-host-provider-dispatch'
import { SshHostNotServedError } from './ssh-host-not-served-error'

describe('legacy SSH repo routing', () => {
  it('refuses local execution for a repo whose ownership is legacy SSH', () => {
    for (const repo of [
      { executionHostId: toSshExecutionHostId('prod-box') },
      { connectionId: 'prod-box', executionHostId: null },
      { connectionId: 'prod-box', executionHostId: toSshExecutionHostId('prod-box') }
    ]) {
      const hostId = getRepoExecutionHostId(repo)
      expect(() => requireReachableGitRoute(hostId)).toThrow()
      expect(() => requireReachableFilesystemRoute(hostId)).toThrow()
    }
  })

  it('the legacy connectionId guard itself refuses the dial', () => {
    expect(() => requireReachableGitRouteForLegacyConnectionId('prod-box')).toThrow(
      SshHostNotServedError
    )
    expect(requireReachableGitRouteForLegacyConnectionId(null).kind).toBe('local')
  })

  it('still routes a clean local repo to the local providers', () => {
    const hostId = getRepoExecutionHostId({})
    expect(requireReachableGitRoute(hostId).kind).toBe('local')
    expect(requireReachableFilesystemRoute(hostId).kind).toBe('local')
  })
})
