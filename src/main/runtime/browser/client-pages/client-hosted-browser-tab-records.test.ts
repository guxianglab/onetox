// A windowless server's tab records for pages paired desktops run: an unpaired desktop's, and ones no
// desktop came back for, are removed, and stay removed after a restart.
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { CLIENT_HOSTED_BROWSER_PAGE_MAX_AGE_MS } from '../../../../shared/workspace-session/client-hosted-browser-page-record'
import type { BrowserTabClientHost } from '../../../../shared/browser/client-hosting/browser-tab-client-host'
import type { Store } from '../../../persistence/loading-store/store'
import {
  closeTrackedTopologyStores,
  emptyTerminalSessionProfile,
  FIXTURE_GIT_WORKTREE_ID as WT,
  openTopologyStore,
  reopenTopologyStore
} from '../../../persistence/terminal-topology/testing/terminal-topology-profile-fixture'
import { OrcaRuntimeService } from '../../orca-runtime'
import { dropUnhostedClientBrowserTabs } from './client-hosted-browser-tab-records'
import { getRuntimeBrowserPageRegistry } from './runtime-browser-page-registry'
import { openClientPageTabFirst } from './browser-client-page-tab-record'
import { getBrowserHostLeaseRegistry } from '../../browser-host/leases/browser-host-lease-registry-instance'

vi.mock('../../../../shared/workspace-layout/layout-owner-switch', () => ({
  ORCA_LAYOUT_OWNER_IS_MAIN: true
}))
vi.mock('../../../telemetry/client', () => ({ track: vi.fn() }))
vi.mock('../../../ssh/config/ssh-config-parser', () => ({
  loadUserSshConfig: () => ({ hosts: [] }),
  sshConfigHostsToTargets: () => []
}))

const directories: string[] = []

afterEach(async () => {
  await closeTrackedTopologyStores()
  for (const directory of directories.splice(0)) {
    rmSync(directory, { recursive: true, force: true })
  }
})

async function openServer() {
  const directory = mkdtempSync(join(tmpdir(), 'orca-client-hosted-tabs-'))
  directories.push(directory)
  const store = await openTopologyStore(directory, emptyTerminalSessionProfile())
  return { directory, store, runtime: new OrcaRuntimeService(store) }
}

/** The saved browser tabs, as the store would load them, with the pairing each was recorded by. */
function savedTabs(store: Store) {
  return (store.getWorkspaceSession().browserTabsByWorktree?.[WT] ?? []).map((tab) => ({
    id: tab.id,
    device: tab.clientHost?.pairedDeviceId ?? null
  }))
}

/** A desktop's own tab, opened (or re-adopted) as a paired desktop's layout.apply carries it. */
async function openOwnTab(store: Store, tabId: string, clientHost: BrowserTabClientHost) {
  const outcome = await store.applyLayoutCommand!({
    type: 'openBrowserTab',
    workspace: WT,
    tabId,
    browserTabId: tabId,
    pageId: `${tabId}-page`,
    clientHost: { ...clientHost, desktopOnly: true }
  })
  expect(outcome.ok).toBe(true)
}

/** A page a desktop runs for the server, written before it starts as the server writes it. */
async function openClientPage(runtime: OrcaRuntimeService, pageId: string, device: string) {
  await runtime.serveBrowserTabs.openThenStart(
    {
      worktreeId: WT,
      pageId,
      url: 'https://example.test/',
      title: '',
      clientHost: { browserHostClientId: `host-${device}`, pairedDeviceId: device, savedAt: 1 }
    },
    async () => {
      getRuntimeBrowserPageRegistry(runtime).publishClientPage({
        browserPageId: pageId,
        workspaceId: WT,
        browserProfileId: 'default',
        executionHostKey: 'execution-host',
        placement: {
          kind: 'client',
          browserHostClientId: `host-${device}`,
          browserHostGeneration: 1,
          pageHostGeneration: 1
        },
        pairedDeviceId: device,
        url: 'https://example.test/',
        loading: false,
        active: false
      })
      return { browserPageId: pageId }
    },
    async () => {}
  )
}

describe('a desktop-hosted page whose tab closes while it starts', () => {
  it('is retired once its desktop publishes it, so no page outlives its tab', async () => {
    const { store, runtime } = await openServer()
    const registry = getRuntimeBrowserPageRegistry(runtime)
    const host = {
      serveBrowserTabs: runtime.serveBrowserTabs,
      getRuntimeBrowserPageRegistry: () => registry,
      getBrowserHostLeaseRegistry: () => getBrowserHostLeaseRegistry(runtime),
      retireRuntimeOwnedBrowserSessionTab: (worktreeId: string, pageId: string) =>
        runtime.retireRuntimeOwnedBrowserSessionTab(worktreeId, pageId),
      notifyHeadlessBrowserSessionTabsChanged: () => {},
      notifyBrowserPageList: () => {},
      resolveBrowserWorkspace: async () => {
        throw new Error('not resolved here')
      }
    }
    const opening = openClientPageTabFirst(
      host,
      {
        url: 'about:blank',
        page: 'page-a',
        placement: { kind: 'client', browserHostClientId: 'host-a' }
      },
      {
        worktree: { id: WT },
        caller: { pairedDeviceId: 'device-a' }
      },
      async (pageId) => {
        // The tab closes (a user, or an unpair) before its desktop answers with the page.
        runtime.serveBrowserTabs.closed(WT, pageId)
        registry.publishClientPage({
          browserPageId: pageId,
          workspaceId: WT,
          browserProfileId: 'default',
          executionHostKey: 'execution-host',
          placement: {
            kind: 'client',
            browserHostClientId: 'host-a',
            browserHostGeneration: 1,
            pageHostGeneration: 1
          },
          pairedDeviceId: 'device-a',
          url: 'about:blank',
          loading: false,
          active: false
        })
        return { browserPageId: pageId }
      }
    )
    await expect(opening).rejects.toMatchObject({ code: 'browser_tab_not_found' })
    await runtime.serveBrowserTabs.closesSettled()
    expect(registry.everyPage()).toEqual([])
    expect(savedTabs(store)).toEqual([])
  })
})

describe('the startup sweep', () => {
  it('drops pages no desktop runs and own tabs not re-adopted in time, and the drop is saved', async () => {
    const { directory, store, runtime } = await openServer()
    const now = 1_800_000_000_000
    await openOwnTab(store, 'own-fresh', {
      browserHostClientId: 'host-a',
      pairedDeviceId: 'a',
      savedAt: now
    })
    await openOwnTab(store, 'own-stale', {
      browserHostClientId: 'host-b',
      pairedDeviceId: 'b',
      savedAt: now - CLIENT_HOSTED_BROWSER_PAGE_MAX_AGE_MS - 1
    })
    await openClientPage(runtime, 'page-a', 'a')
    // Restarted: no desktop has published its page again yet, and none ever will for this one.
    const restarted = await reopenTopologyStore(store, directory)
    const runtimeAfter = new OrcaRuntimeService(restarted)

    dropUnhostedClientBrowserTabs(runtimeAfter, now)
    await runtimeAfter.serveBrowserTabs.closesSettled()

    const kept = [{ id: 'own-fresh', device: 'a' }]
    expect(savedTabs(restarted)).toEqual(kept)
    expect(savedTabs(await reopenTopologyStore(restarted, directory))).toEqual(kept)
  })
})
