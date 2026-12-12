import { useCallback } from 'react'
import type { WorktreeMeta } from '../../../../../../shared/worktree/meta-types'
import type { WorkspaceAttachment } from '../../../../../../shared/worktree/types'
import type { WorkspaceAttachmentMutation } from '../../../../../../shared/workspace-attachments/workspace-attachment-mutation'
import { getWorkspaceAttachmentKey } from '../../../../../../shared/workspace-attachments/workspace-attachment-normalization'
import { buildWorkspaceAttachmentEdits } from '../metadata/worktree-attachment-editing'
import type { WorktreeCardPrDisplay } from '../review/worktree-card-pr-display'
import {
  getReadonlyWorkspaceAttachments,
  getWorkspaceAttachments,
  hasWorkspaceAttachments
} from '../../../../../../shared/workspace-attachments/workspace-attachments'
import { toast } from 'sonner'

import { openLinkedUrlInWorkspaceBrowser } from './worktree-card-linked-url-open'
import './WorktreeCardMeta'
import { hasWorktreeCardDetails } from '../metadata/WorktreeCardMetaBadges'
import { usePromptCacheCountdownStartedAt } from '../activity/CacheTimer'
import { useIsWorktreePickingSendTarget } from '../activity/use-worktree-agent-send-targets'
import { useWorktreeAgentExpansionState } from '../activity/worktree-card-agents-expansion-state'
import { useWorktreeAgentRows } from '../activity/useWorktreeAgentRows'
import type { WorktreeCardSecondaryDetailsInputs } from './worktree-card-secondary-details-inputs'import { useWorktreeBot } from '@/components/bots/use-worktree-bot'
import { selectBotsEnabled } from '@/lib/bots-enabled'
import { useAppStore } from '@/store'

export function useWorktreeCardSecondaryDetails({
  worktree,
  statusPrDisplay,
  showStatus,
  showIssue,
  showLinearIssue,
  showPR,
  showAutomation,
  showCli,
  showBot = true,
  showComment,
  showPorts,
  issueDisplay,
  linearIssueDisplay,
  prDisplay,
  linkedGitLabMR,
  linkedGiteaPR,
  newCardStyle,
  newCardStyleV2,
  compactCards,
  cardDetails,
  agentActivityDisplayMode,
  workspacePorts,
  updateWorktreeMeta,
  settings
}: WorktreeCardSecondaryDetailsInputs) {
  // Why: unread lives in the left status lane, so the Status toggle owns both the dot/PR slot and unread emphasis.
  const showUnreadEmphasis = showStatus && worktree.isUnread
  const hoverIssue = issueDisplay
  const hoverLinearIssue = linearIssueDisplay
  const hoverReview = prDisplay
  const statusLaneReview = statusPrDisplay ?? hoverReview
  const hoverComment = worktree.comment
  const metaIssue = showIssue ? hoverIssue : null
  const metaLinearIssue = showLinearIssue ? hoverLinearIssue : null
  const metaReview = showPR ? hoverReview : null
  const metaAutomationProvenance = showAutomation ? worktree.automationProvenance : null
  const metaCliProvenance = showCli ? worktree.cliProvenance : null
  const botsEnabled = useAppStore(selectBotsEnabled)
  const metaBot = useWorktreeBot(
    worktree,
    showBot && botsEnabled && settings?.botsEnabled !== false
  )
  const metaComment = showComment ? hoverComment : null
  const showInlineAgentList = cardDetails.inlineAgents
  const inlineAgentRows = useWorktreeAgentRows(
    worktree.id,
    newCardStyle || showInlineAgentList,
    worktree.hostId
  )
  const canFoldInV2 =
    newCardStyleV2 &&
    showInlineAgentList &&
    agentActivityDisplayMode === 'compact' &&
    inlineAgentRows.length > 0
  const { compactRootListExpanded } = useWorktreeAgentExpansionState(
    worktree.id,
    worktree.hostId,
    canFoldInV2
  )
  const pickingSendTarget = useIsWorktreePickingSendTarget(worktree.id, canFoldInV2)
  // Why: must match WorktreeCardAgentsGate's fold, which unfolds while picking a send target.
  const foldedInNewStyle = canFoldInV2 && !pickingSendTarget && !compactRootListExpanded
  const inlineAgentRowsVisible =
    showInlineAgentList &&
    agentActivityDisplayMode === 'compact' &&
    inlineAgentRows.length > 0 &&
    !foldedInNewStyle
  const showAggregateCacheTimer = !compactCards && !inlineAgentRowsVisible
  const openLinkedUrlInBrowser = useCallback(
    (url: string): void => void openLinkedUrlInWorkspaceBrowser(worktree.id, url),
    [worktree.id]
  )
  const handleOpenIssueInBrowser = openLinkedUrlInBrowser
  const handleOpenReviewInBrowser = openLinkedUrlInBrowser
  const hoverReviewProvider = hoverReview?.provider
  const canUnlinkReview =
    (hoverReviewProvider === 'gitlab' && linkedGitLabMR !== null) ||
    (hoverReviewProvider === 'gitea' && linkedGiteaPR !== null)
  const hasExplicitLinkedReview =
    (hoverReviewProvider === 'gitlab' && linkedGitLabMR !== null) ||
    (hoverReviewProvider === 'gitea' && linkedGiteaPR !== null)
  const handleUnlinkReview = useCallback(
    async (item?: WorkspaceAttachment) => {
      let updates: Partial<WorktreeMeta> & WorkspaceAttachmentMutation
      if (item) {
        const initial = getWorkspaceAttachments(worktree)
        const key = getWorkspaceAttachmentKey(item)
        const draft = initial.filter((entry) => getWorkspaceAttachmentKey(entry) !== key)
        updates = buildWorkspaceAttachmentEdits({ initial, draft })
      } else {
        switch (hoverReview?.provider) {
          case 'gitlab':
            updates = { linkedGitLabMR: null }
            break
          case 'gitea':
            updates = { linkedGiteaPR: null }
            break
          case 'unsupported':
          case undefined:
            return
        }
      }
      const result = await updateWorktreeMeta(worktree.id, updates, {
        executionHostId: worktree.hostId ?? 'local'
      })
      if (!result.ok) {
        toast.error(result.error)
      }
    },
    [hoverReview, updateWorktreeMeta, worktree]
  )
  // PR focused (v1) draws the PR in its status lane; v2 draws reviews beside the title; Classic lists it with details.
  const reviewInStatusLane = newCardStyle && !newCardStyleV2
  const hasDetailAttachments = newCardStyleV2
    ? getReadonlyWorkspaceAttachments(worktree).some((item) => item.type === 'issue')
    : hasWorkspaceAttachments(worktree)
  const hasDetails =
    hasDetailAttachments ||
    hasWorktreeCardDetails({
      issue: metaIssue,
      linearIssue: metaLinearIssue,
      review: newCardStyle ? null : metaReview,
      comment: metaComment,
      automationProvenance: metaAutomationProvenance,
      cliProvenance: metaCliProvenance,
      bot: metaBot
    })
  const hasPorts = showPorts && workspacePorts.length > 0
  const cacheStartedAt = usePromptCacheCountdownStartedAt(worktree.id, showAggregateCacheTimer)
  // Reuse subscribed card settings to avoid another per-card listener on every store write.
  const cacheTtlMs = showAggregateCacheTimer ? (settings?.promptCacheTtlMs ?? 0) : 0

  return {
    showUnreadEmphasis,
    hoverIssue,
    hoverLinearIssue,
    hoverReview,
    statusLaneReview,
    hoverComment,
    metaIssue,
    metaLinearIssue,
    metaReview,
    metaAutomationProvenance,
    metaCliProvenance,
    metaBot,
    metaComment,
    showInlineAgentList,
    inlineAgentRows,
    handleOpenIssueInBrowser,
    canUnlinkReview,
    handleOpenReviewInBrowser,
    hasExplicitLinkedReview,
    handleUnlinkReview,
    reviewInStatusLane,
    hasDetails,
    hasPorts,
    cacheStartedAt,
    cacheTtlMs
  }
}
