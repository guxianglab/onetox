import { throwIfSignalAborted } from '../../../shared/concurrency/abort-signal-reason'
import { lstat, stat, readFile, realpath } from 'node:fs/promises'
import { removeHostTree, removeUnregisteredHostCheckout } from '../../filesystem/host-tree-removal'
import type { WorktreeProofAccess } from './worktree-orphan-gitdir-proof'

export type LocalWorktreeFilesystemOptions = { wslDistro?: string }

export type CheckoutMarkerState =
  | { kind: 'absent' }
  | { kind: 'file'; identity: string }
  | { kind: 'other' }

export type CheckoutRootState =
  | { kind: 'absent' }
  | { kind: 'directory'; identity?: string }
  | { kind: 'other' }

export type RemoveLocalWorktreeMarkerOptions = {
  markerLast?: boolean
  expectedMarker?: string
  forbidAnyMarker?: boolean
  expectedRoot?: string
  requireMarker?: boolean
  alreadyAbsent?: boolean
}

/** Paths as the filesystem that owns them spells them; local checkouts stay as spelled. */
export async function toLocalWorktreeRuntimePaths(
  targetPaths: readonly string[],
  _options: LocalWorktreeFilesystemOptions = {},
  _signal?: AbortSignal
): Promise<string[]> {
  return [...targetPaths]
}

export function getLocalWorktreePathAccess(
  _options: LocalWorktreeFilesystemOptions = {},
  _targetPathHint?: string
): WorktreeProofAccess {
  return {
    statPath: (path) => lstat(path),
    layoutStatPath: (path) => stat(path),
    readPath: (path) => readFile(path, 'utf8'),
    realPath: (path) => realpath(path)
  }
}

export async function readWslCheckoutRootState(
  _targetPath: string,
  _options: LocalWorktreeFilesystemOptions = {}
): Promise<CheckoutRootState | null> {
  // No workspace is served from a WSL guest anymore, so no guest-root state exists.
  return null
}

export async function readWslCheckoutMarkerState(
  _targetPath: string,
  _options: LocalWorktreeFilesystemOptions = {}
): Promise<CheckoutMarkerState | null> {
  return null
}

/** `markerLast` keeps the entry `.git` resolves to (matched by identity, so a case-folding mount's `.GIT` stays too, and a differently cased sibling is removed first) until everything else is gone, so a failed delete still proves whose folder it is. */
export async function removeLocalWorktreePath(
  targetPath: string,
  _options: LocalWorktreeFilesystemOptions = {},
  signal?: AbortSignal,
  markerOptions: RemoveLocalWorktreeMarkerOptions = {}
): Promise<void> {
  throwIfSignalAborted(signal)
  if (markerOptions.alreadyAbsent) {
    return
  }
  const { markerLast = false } = markerOptions
  await (markerLast
    ? removeUnregisteredHostCheckout(targetPath, signal, markerOptions)
    : removeHostTree(targetPath, { signal, identifyBlockingProcesses: true }))
}
