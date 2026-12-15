import { describe, expect, it } from 'vitest'
import type { SidebarHostOption } from '../../worktree-list/controls/sidebar-host-options'
import { addRepoOpenTargetHostId } from './add-repo-open-target-host'

function host(
  id: SidebarHostOption['id'],
  overrides: Partial<SidebarHostOption> = {}
): SidebarHostOption {
  return {
    id,
    label: id,
    detail: '',
    kind: 'runtime',
    health: 'available',
    presence: 'configured',
    ...overrides
  }
}

const local = host('local', { kind: 'local', health: 'local', presence: 'local' })
const dropped = host('runtime:dropped')
const contextual = host('runtime:contextual')
const hosts = [local, dropped, contextual]

function target(
  picks: Partial<Record<'preferredHost' | 'defaultHost', SidebarHostOption>>
): string | null {
  return addRepoOpenTargetHostId({
    preferredHost: undefined,
    defaultHost: undefined,
    focusedHost: local,
    pairedWebRuntimeHost: undefined,
    selectableHosts: hosts,
    isWebClient: false,
    ...picks
  })
}

describe('addRepoOpenTargetHostId', () => {
  it('opens on the host the dialog was opened for, over the contextual default', () => {
    expect(target({ preferredHost: dropped, defaultHost: contextual })).toBe(dropped.id)
  })

  it('opens on the contextual host over the focused host', () => {
    expect(target({ defaultHost: contextual })).toBe(contextual.id)
  })

  it('opens on the focused host without a contextual default', () => {
    expect(target({})).toBe(local.id)
  })
})
