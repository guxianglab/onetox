import { getDetachedWorkspaceReviewRequest } from '@/components/sidebar/workspace-card/review/workspace-detached-review-request'
import {
  getRepoExecutionHostId,
  normalizeExecutionHostId,
  parseExecutionHostId,
  type ExecutionHostId
} from '../../../../../../shared/execution-host/execution-host'
import {
  getPRAutoRefreshCadenceForHost,
  reviewRefreshIntervalMs
} from '../../../../../../shared/source-control/hosted-review/review-refresh-policy'
import {
  selectDetectedWorktreesByRepo,
  selectFolderWorkspaces,
  selectWorktreesByRepo
} from '../../../workspaces/catalog/workspace-record-fields'
import type { AppState } from '../../../types'
import { getHostedReviewCacheKey, linkedReviewHintKey } from '../hosted-review-cache-identity'
import type { VisibleHostedReviewRefreshTarget } from './visible-hosted-review-refresh-scheduler'

function isHostVisible(state: AppState, hostId: ExecutionHostId): boolean {
  const visibleHosts =
    state.visibleWorkspaceHostIds ??
    (state.workspaceHostScope && state.workspaceHostScope !== 'all'
      ? [state.workspaceHostScope]
      : null)
  return !visibleHosts || visibleHosts.includes(hostId)
}

function ownerCadenceHost(hostId: ExecutionHostId): string | null {
  const parsed = parseExecutionHostId(hostId)
  return parsed?.kind === 'runtime' ? parsed.environmentId : null
}

/** Build background auto-refresh targets for visible GitLab/Gitea worktree reviews. */
export function getVisibleHostedReviewRefreshTargets(
  state: AppState,
  getState: () => AppState,
  options?: { selectedOnly?: boolean }
): VisibleHostedReviewRefreshTarget[] {
  const targets = new Map<string, VisibleHostedReviewRefreshTarget>()
  const revisions = new Map<string, Map<string, string>>()
  const hostIdByRepoId = new Map(state.repos.map((repo) => [repo.id, getRepoExecutionHostId(repo)]))
  const worktreesByRepo = selectWorktreesByRepo(state)

  for (const worktrees of Object.values(worktreesByRepo)) {
    for (const worktree of worktrees) {
      if (worktree.isArchived || worktree.isBare) {
        continue
      }
      const hostId =
        normalizeExecutionHostId(worktree.hostId) ?? hostIdByRepoId.get(worktree.repoId)
      if (!hostId) {
        continue
      }
      const repo = state.repos.find(
        (entry) => entry.id === worktree.repoId && getRepoExecutionHostId(entry) === hostId
      )
      if (!repo || (repo.kind && repo.kind !== 'git')) {
        continue
      }
      const selected = state.activeWorktreeId === worktree.id
      if ((options?.selectedOnly && !selected) || (!selected && !isHostVisible(state, hostId))) {
        continue
      }
      const branch = worktree.branch.replace(/^refs\/heads\//, '').trim()
      const exactRequest = getDetachedWorkspaceReviewRequest(worktree, repo)
      if ((!branch || branch === 'HEAD') && !exactRequest) {
        continue
      }
      const key =
        exactRequest?.key ??
        getHostedReviewCacheKey(
          repo.path,
          branch,
          state.settings,
          repo.id,
          repo.connectionId,
          hostId,
          true
        )
      const hostedEntry = state.hostedReviewCache[key]
      const hints = {
        linkedGitLabMR: worktree.linkedGitLabMR ?? null,
        linkedGiteaPR: worktree.linkedGiteaPR ?? null
      }
      const review = hostedEntry?.data ?? null
      const fetchedAt = hostedEntry?.fetchedAt ?? null
      const cadenceHost = ownerCadenceHost(hostId)
      const cadence = getPRAutoRefreshCadenceForHost(cadenceHost)
      const intervalInput = {
        state: review?.state,
        checksStatus: review?.status,
        hasReview: review ? true : fetchedAt !== null ? false : null,
        selected
      }
      const target: VisibleHostedReviewRefreshTarget = {
        key,
        revision: `${worktree.head ?? ''}|${linkedReviewHintKey(hints)}`,
        fetchedAt,
        selected,
        cadence,
        cadenceHost,
        intervalMs: reviewRefreshIntervalMs(intervalInput, cadence),
        foregroundIntervalMs: reviewRefreshIntervalMs(intervalInput, 'default'),
        refresh: async (force = true, _signal, intent) => {
          const background = intent === 'timer' || intent === 'retry' || undefined
          const before = getState()
          const beforeFetchedAt = before.hostedReviewCache[key]?.fetchedAt
          await before.fetchHostedReviewForBranch(repo.path, branch, {
            ...hints,
            ...(exactRequest ? { exactReviewKey: key } : {}),
            force,
            repoId: repo.id,
            repoOwnerExecutionHostId: hostId,
            currentHeadOid: exactRequest ? null : worktree.head,
            active: selected,
            admissionTier: selected ? 'interactive' : 'background',
            background
          })
          const afterFetchedAt = getState().hostedReviewCache[key]?.fetchedAt
          return (
            afterFetchedAt !== undefined &&
            (beforeFetchedAt === undefined || afterFetchedAt > beforeFetchedAt)
          )
        }
      }
      const branchRevisions = revisions.get(key) ?? new Map<string, string>()
      branchRevisions.set(worktree.id, target.revision)
      revisions.set(key, branchRevisions)
      const previous = targets.get(key)
      if (!previous || (selected && !previous.selected)) {
        targets.set(key, target)
      }
    }
  }

  for (const [key, target] of targets) {
    target.aliasRevisions = revisions.get(key)
    target.revision = [...(target.aliasRevisions?.values() ?? [])].sort().join(';')
  }
  return [...targets.values()]
}

export function visibleHostedReviewRefreshInputsChanged(
  state: AppState,
  previous: AppState
): boolean {
  return (
    state.activeWorktreeId !== previous.activeWorktreeId ||
    state.visibleWorkspaceHostIds !== previous.visibleWorkspaceHostIds ||
    state.workspaceHostScope !== previous.workspaceHostScope ||
    selectWorktreesByRepo(state) !== selectWorktreesByRepo(previous) ||
    selectDetectedWorktreesByRepo(state) !== selectDetectedWorktreesByRepo(previous) ||
    state.repos !== previous.repos ||
    state.settings !== previous.settings ||
    state.hostedReviewCache !== previous.hostedReviewCache ||
    selectFolderWorkspaces(state) !== selectFolderWorkspaces(previous) ||
    state.projectGroups !== previous.projectGroups
  )
}
