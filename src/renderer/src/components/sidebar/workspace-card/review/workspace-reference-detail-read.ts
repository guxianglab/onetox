import { useAppStore } from '@/store'
import type { AppState } from '@/store/types'
import { PrioritySemaphore } from '../../../../../../shared/concurrency/priority-semaphore'
import { getRepoExecutionHostId } from '../../../../../../shared/execution-host/execution-host'
import { canReadWorkspaceReferenceReview } from './workspace-reference-review-source'
import {
  matchWorkspaceReferenceReview,
  type WorkspaceReferenceDetails,
  type WorkspaceReferenceRequest
} from './workspace-reference-details'

type Entry<T> = { data: T | null; fetchedAt: number; stale?: boolean }
const reads = new PrioritySemaphore(3)

function hostedReviewEntryReader(key: string) {
  return (state: AppState) => state.hostedReviewCache[key]
}

function lookup<T>(
  state: AppState,
  getRawEntry: (state: AppState) => Entry<T> | undefined,
  read: (signal?: AbortSignal) => Promise<T | null>,
  project: (value: T) => WorkspaceReferenceDetails | null
) {
  const entry = getRawEntry(state)
  return {
    getRawEntry,
    getEntry: () => entry && { ...entry, data: entry.data && project(entry.data) },
    read: async (signal?: AbortSignal) => {
      const value = await read(signal)
      return value && project(value)
    }
  }
}

export function getWorkspaceReferenceLookup(request: WorkspaceReferenceRequest, state: AppState) {
  const { item, workspace, repo } = request
  if (item.type !== 'issue') {
    if (!repo || !canReadWorkspaceReferenceReview(request, request.knownProvider)) {
      return null
    }
    return lookup(
      state,
      hostedReviewEntryReader(request.key),
      () =>
        state.fetchHostedReviewForBranch(repo.path, workspace.branch ?? '', {
          exactReviewKey: request.key,
          repoId: repo.id,
          repoOwnerExecutionHostId: getRepoExecutionHostId(repo),
          admissionTier: request.admissionTier ?? 'interactive',
          background: request.background,
          linkedGitLabMR: item.provider === 'gitlab' ? item.number : null,
          linkedGiteaPR: item.provider === 'gitea' ? item.number : null
        }),
      (review) =>
        matchWorkspaceReferenceReview(item, review)
          ? { title: review.title, url: review.url, review }
          : null
    )
  }
  return null
}

export async function readWorkspaceReferenceDetails(
  request: WorkspaceReferenceRequest,
  signal?: AbortSignal
): Promise<WorkspaceReferenceDetails | null> {
  const release = await reads.acquire(request.admissionTier === 'background' ? 1 : 0, signal)
  try {
    if (signal?.aborted) {
      return null
    }
    return (
      (await getWorkspaceReferenceLookup(request, useAppStore.getState())?.read(signal)) ?? null
    )
  } finally {
    // Native reads retain admission until settlement, even after demand disappears.
    release()
  }
}
