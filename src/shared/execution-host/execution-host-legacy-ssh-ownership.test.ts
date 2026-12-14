// Review acceptance: a legacy SSH repo's ownership must never load as this machine's.
import { describe, expect, it } from 'vitest'
import {
  getRepoExecutionHostId,
  isRepoOnCatalogHost,
  isUnresolvedOwnerHostId,
  LOCAL_EXECUTION_HOST_ID,
  toSshExecutionHostId,
  UNRESOLVED_OWNER_HOST_ID
} from './execution-host'

describe('legacy SSH repo ownership', () => {
  it('maps a legacy ssh: host spelling to the unresolved-owner sentinel, never local', () => {
    expect(getRepoExecutionHostId({ executionHostId: toSshExecutionHostId('prod-box') })).toBe(
      UNRESOLVED_OWNER_HOST_ID
    )
    expect(getRepoExecutionHostId({ executionHostId: 'ssh:prod-box' })).toBe(
      UNRESOLVED_OWNER_HOST_ID
    )
  })

  it('keeps mapping a legacy connectionId to the unresolved-owner sentinel', () => {
    expect(getRepoExecutionHostId({ connectionId: 'prod-box' })).toBe(UNRESOLVED_OWNER_HOST_ID)
    expect(getRepoExecutionHostId({ connectionId: 'prod-box', executionHostId: null })).toBe(
      UNRESOLVED_OWNER_HOST_ID
    )
  })

  it('still answers local for a repo with no legacy ownership', () => {
    expect(getRepoExecutionHostId({})).toBe(LOCAL_EXECUTION_HOST_ID)
    expect(getRepoExecutionHostId({ executionHostId: 'local' })).toBe(LOCAL_EXECUTION_HOST_ID)
    expect(getRepoExecutionHostId({ connectionId: null })).toBe(LOCAL_EXECUTION_HOST_ID)
  })

  it('never proves catalog locality for legacy ownership', () => {
    expect(isRepoOnCatalogHost({ executionHostId: toSshExecutionHostId('prod-box') })).toBe(false)
    expect(isRepoOnCatalogHost({ connectionId: 'prod-box' })).toBe(false)
    expect(isRepoOnCatalogHost({ executionHostId: 'local', connectionId: null })).toBe(true)
    expect(isRepoOnCatalogHost({})).toBe(true)
  })

  it('the unresolved-owner sentinel is a parseable host id no environment owns', () => {
    expect(isUnresolvedOwnerHostId(UNRESOLVED_OWNER_HOST_ID)).toBe(true)
  })
})
