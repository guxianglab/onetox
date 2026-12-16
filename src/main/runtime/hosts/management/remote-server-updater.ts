import {
  isEnterpriseFeatureEnabled,
  isEnterpriseUpdateFeedConfigured
} from '../../../../shared/enterprise'

// The install mode is a free-form string; the enterprise host names 'unsupported-headless-serve',
// 'manual' and 'automatic'.
export type RemoteServerUpdateInstallMode = string

export type RemoteServerUpdateInstallOptions = Record<string, unknown>
export type RemoteServerUpdateInstallResult = {
  installed: boolean
  reason?: string
}
export type RemoteServerUpdaterSnapshot = {
  appVersion: string
  runtimeId: string
  support: {
    installMode: RemoteServerUpdateInstallMode
    automatic: boolean
    reason?: string
  }
  status: { state: string; [key: string]: unknown }
}
export type UpdateCheckOptions = Record<string, unknown>

type MaybePromise<T> = T | Promise<T>

export type RemoteServerUpdaterAdapter = {
  getSnapshot: (runtimeId: string) => MaybePromise<RemoteServerUpdaterSnapshot>
  check: (
    runtimeId: string,
    options?: UpdateCheckOptions
  ) => MaybePromise<RemoteServerUpdaterSnapshot>
  download: (runtimeId: string) => MaybePromise<RemoteServerUpdaterSnapshot>
  install: (
    runtimeId: string,
    options?: RemoteServerUpdateInstallOptions
  ) => MaybePromise<RemoteServerUpdateInstallResult>
  /** Stops admitting operations, cancels the one in flight and resolves once its work has settled. */
  close?: () => Promise<void>
}

let configuredInstallMode: RemoteServerUpdateInstallMode = 'unsupported-headless-serve'

const unavailableSnapshot = (runtimeId: string): RemoteServerUpdaterSnapshot => ({
  appVersion: process.env.ORCA_APP_VERSION ?? '0.0.0-dev',
  runtimeId,
  support: {
    installMode: configuredInstallMode,
    automatic: false,
    reason: 'updater-unavailable'
  },
  status: { state: 'idle' }
})

let configured = false
let warnedSnapshotUnavailable = false
let adapter: RemoteServerUpdaterAdapter = {
  getSnapshot: unavailableSnapshot,
  check: () => {
    throw new Error('remote_update_manual_required')
  },
  download: () => {
    throw new Error('remote_update_manual_required')
  },
  install: () => {
    throw new Error('remote_update_manual_required')
  }
}

export function configureRemoteServerUpdater(
  next: RemoteServerUpdaterAdapter,
  installMode: RemoteServerUpdateInstallMode,
  advertisesCapability = true
): void {
  // Upstream builds gate on the feature flag; the enterprise build keeps intranet self-update
  // (owner decision 2026-12-14), so a configured intranet feed enables it there too.
  if (!isEnterpriseFeatureEnabled('autoUpdater') && !isEnterpriseUpdateFeedConfigured()) {
    return
  }
  adapter = next
  configuredInstallMode = installMode
  configured = advertisesCapability
}

/** Host shutdown joins the updater's in-flight work here; a host whose updater owns none resolves at once. */
export async function closeRemoteServerUpdater(): Promise<void> {
  await adapter.close?.()
}

// Why: a host without an enabled updater must not advertise updater.remote-control.v1 or updater.pinned-version.v1.
export function isRemoteServerUpdaterConfigured(): boolean {
  return configured
}

// Why: status.get and updater.getStatus await this; an updater that fails to load (#53031) must degrade to unavailable, not fail them.
export async function getRemoteServerUpdaterSnapshot(
  runtimeId: string
): Promise<RemoteServerUpdaterSnapshot> {
  let snapshot: RemoteServerUpdaterSnapshot
  try {
    snapshot = await adapter.getSnapshot(runtimeId)
  } catch (error) {
    // Why: the updater import rejection is cached, so this would repeat on every status read until restart.
    if (!warnedSnapshotUnavailable) {
      warnedSnapshotUnavailable = true
      console.warn('[updater] updater snapshot unavailable:', error)
    }
    snapshot = unavailableSnapshot(runtimeId)
  }
  return snapshot
}

export async function checkRemoteServerUpdater(
  runtimeId: string,
  options?: UpdateCheckOptions
): Promise<RemoteServerUpdaterSnapshot> {
  return options ? await adapter.check(runtimeId, options) : await adapter.check(runtimeId)
}

export async function downloadRemoteServerUpdater(
  runtimeId: string
): Promise<RemoteServerUpdaterSnapshot> {
  return await adapter.download(runtimeId)
}

export async function installRemoteServerUpdater(
  runtimeId: string,
  options?: RemoteServerUpdateInstallOptions
): Promise<RemoteServerUpdateInstallResult> {
  return options ? await adapter.install(runtimeId, options) : await adapter.install(runtimeId)
}
