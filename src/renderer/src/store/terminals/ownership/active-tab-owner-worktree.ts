import type { TerminalTab } from '../../../../../shared/workspace-layout/terminal-tab-types'

/** Prefer active-worktree matches for duplicate tab IDs; arbitrary first ownership prevents activeTabId repair converging and loops React #185. */
export function resolveActiveTabOwnerWorktreeId(
  tabsByWorktree: Record<string, TerminalTab[]>,
  activeWorktreeId: string | null,
  tabId: string
): string | null {
  let firstOwnerId: string | null = null
  let ownerCount = 0
  // Find during own-key iteration; direct indexing resolves inherited toString and can throw on some().
  // Preserve falsy-but-valid active IDs, including empty string, instead of falling back to first match.
  let activeOwnerId: string | null = null
  // Own keys avoid per-worktree pair allocations on every activation while retaining safe indexing.
  for (const worktreeId of Object.keys(tabsByWorktree)) {
    const tabs = tabsByWorktree[worktreeId]
    if (!tabs.some((tab) => tab.id === tabId)) {
      continue
    }
    ownerCount += 1
    if (firstOwnerId === null) {
      firstOwnerId = worktreeId
    }
    if (worktreeId === activeWorktreeId) {
      activeOwnerId = worktreeId
    }
  }

  if (ownerCount > 1 && activeOwnerId !== null) {
    return activeOwnerId
  }
  return firstOwnerId
}
