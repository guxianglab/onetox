import { describe, expect, it } from 'vitest'
import type { Translate } from '@/i18n/use-translate'
import type { AutomationOwnerRef } from '../../../../../shared/automations/ownership/automation-owner-ref'
import type { AutomationHostCatalogEntry } from '../hosts/automation-host-catalog-types'
import {
  currentRemovableUncheckedHost,
  externalAutomationUncheckedHosts,
  externalAutomationUncheckedSummary
} from './external-automation-unchecked-hosts'

const desktopSelf: AutomationOwnerRef = {
  authority: { kind: 'desktop' },
  selector: { kind: 'self' }
}
const serverSelf: AutomationOwnerRef = {
  authority: { kind: 'runtime', environmentId: 'env-1', pairingRevision: 1 },
  selector: { kind: 'self' }
}
const otherServerSelf: AutomationOwnerRef = {
  authority: { kind: 'runtime', environmentId: 'env-2', pairingRevision: 1 },
  selector: { kind: 'self' }
}

const failure = (owner: AutomationOwnerRef, message: string) => ({
  scope: { owner, provider: 'openclaw' as const },
  message
})
const entry = (
  owner: AutomationOwnerRef,
  label: string,
  extra: Partial<AutomationHostCatalogEntry> = {}
): AutomationHostCatalogEntry =>
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: a partial catalog entry; these helpers read only owner, label and catalogState.
  ({ owner, label, catalogState: 'authoritative', ...extra }) as AutomationHostCatalogEntry
const t: Translate = (_key, fallback) => fallback

describe('externalAutomationUncheckedHosts', () => {
  it('offers removal only for a current host this desktop can remove', () => {
    const removed = otherServerSelf
    const hosts = externalAutomationUncheckedHosts(
      [desktopSelf, serverSelf, removed].map((owner) => failure(owner, 'x')),
      [
        entry(desktopSelf, 'This computer'),
        entry(serverSelf, 'server'),
        entry(removed, 'old-server', { catalogState: 'removed' })
      ],
      t
    )

    expect(hosts.map((host) => host.removal)).toEqual([
      null,
      { hostId: 'runtime:env-1', target: { kind: 'runtime', environmentId: 'env-1' } },
      null
    ])
  })

  it('folds several failed providers on one host into one host with every distinct reason', () => {
    const hosts = externalAutomationUncheckedHosts(
      [
        failure(serverSelf, 'connection refused'),
        failure(serverSelf, 'timed out'),
        failure(serverSelf, 'connection refused')
      ],
      [entry(serverSelf, 'server')],
      t
    )

    expect(hosts).toHaveLength(1)
    expect(hosts[0].label).toBe('server')
    expect(hosts[0].reasons).toEqual(['connection refused', 'timed out'])
  })
})

describe('currentRemovableUncheckedHost', () => {
  const summaryFor = (owner: AutomationOwnerRef, extra: Partial<AutomationHostCatalogEntry> = {}) =>
    externalAutomationUncheckedSummary([failure(owner, 'x')], [entry(owner, 'server', extra)], t)
  const selectedKey = summaryFor(serverSelf)!.hosts[0].key

  it('keeps a selection while the same host is still removable', () => {
    expect(currentRemovableUncheckedHost(summaryFor(serverSelf), selectedKey)?.label).toBe('server')
  })

  it('drops a selection once its host is gone or removed from the catalog', () => {
    expect(currentRemovableUncheckedHost(null, selectedKey)).toBeNull()
    expect(currentRemovableUncheckedHost(summaryFor(otherServerSelf), selectedKey)).toBeNull()
    expect(
      currentRemovableUncheckedHost(
        summaryFor(serverSelf, { catalogState: 'removed' }),
        selectedKey
      )
    ).toBeNull()
  })
})
