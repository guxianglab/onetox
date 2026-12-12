import { useCallback } from 'react'
import { refreshHostedReviewCard } from '@/store/slices/hosted-review/hosted-review-card-refresh'
import { resolveCreatedHostedReviewLink } from '../../source-control/review/source-control-created-review-link'
import type { HostedReviewProvider } from '../../../../../../shared/source-control/hosted-review/hosted-review-contracts'
import type { ChecksPanelControllerState } from '../panel/use-checks-panel-controller-state'
import type { ChecksPanelContextState } from '../review-state/use-checks-panel-context-state'
import type { ChecksPanelPollingState } from '../refresh/use-checks-panel-polling'
import { createdReviewIsForeground } from '../../hosted-review/creation/created-review-foreground'

export type ChecksPanelCreatedReviewInput = Pick<
  ChecksPanelControllerState,
  | 'activeWorktree'
  | 'activeWorktreeId'
  | 'branch'
  | 'fetchHostedReviewForBranch'
  | 'repo'
  | 'setRightSidebarOpen'
  | 'setRightSidebarTab'
  | 'updateWorktreeMeta'
> &
  Pick<ChecksPanelContextState, 'linkedGiteaPR' | 'linkedGitLabMR'> &
  Pick<ChecksPanelPollingState, 'fetchGitLabDetails'>

export function useChecksPanelCreatedReview(model: ChecksPanelCreatedReviewInput) {
  const {
    activeWorktree,
    activeWorktreeId,
    branch,
    fetchGitLabDetails,
    fetchHostedReviewForBranch,
    linkedGiteaPR,
    linkedGitLabMR,
    repo,
    setRightSidebarOpen,
    setRightSidebarTab,
    updateWorktreeMeta
  } = model
  // Read outside the callback so its deps name exactly what it uses.
  const currentHeadOid = activeWorktree?.head ?? null
  return useCallback(
    async (
      result: {
        provider: HostedReviewProvider
        number: number
        url: string
      },
      // Late creation still links its worktree but must not update a panel that switched context.
      panelShowsReview: boolean
    ): Promise<void> => {
      if (!repo || !branch) {
        return
      }
      if (createdReviewIsForeground(activeWorktreeId, panelShowsReview)) {
        setRightSidebarOpen(true)
        setRightSidebarTab('checks')
      }
      try {
        const createdLink = resolveCreatedHostedReviewLink(result.provider, result.number)
        if (activeWorktreeId && result.provider !== 'unsupported') {
          await updateWorktreeMeta(activeWorktreeId, createdLink.worktree)
        }
        if (!panelShowsReview) {
          return
        }
        const linkedReviewNumbers = {
          linkedGitLabMR,
          linkedGiteaPR,
          ...createdLink.lookup
        }
        if (result.provider === 'gitlab') {
          const refreshedReview = await refreshHostedReviewCard(fetchHostedReviewForBranch, {
            repoPath: repo.path,
            repoId: repo.id,
            branch,
            currentHeadOid,
            ...linkedReviewNumbers
          })
          const refreshedGitLabReview =
            refreshedReview?.provider === 'gitlab' ? refreshedReview : null
          await fetchGitLabDetails({
            mrNumberOverride: result.number,
            headShaOverride: refreshedGitLabReview?.headSha,
            projectRefOverride: refreshedGitLabReview?.gitlabProject,
            commitAsCurrent: true
          })
          return
        }
        await refreshHostedReviewCard(fetchHostedReviewForBranch, {
          repoPath: repo.path,
          repoId: repo.id,
          branch,
          currentHeadOid,
          ...linkedReviewNumbers
        })
      } catch {
        // The success toast keeps the hosted URL available; Checks can be refreshed manually.
      }
    },
    [
      currentHeadOid,
      activeWorktreeId,
      branch,
      fetchGitLabDetails,
      fetchHostedReviewForBranch,
      linkedGiteaPR,
      linkedGitLabMR,
      repo,
      setRightSidebarOpen,
      setRightSidebarTab,
      updateWorktreeMeta
    ]
  )
}
