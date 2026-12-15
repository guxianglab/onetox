import type { WorkspaceAttachment, Worktree } from '../../../../../../shared/worktree/types'
import type { Repo } from '../../../../../../shared/repository/repo-types'
import {
  type TaskSourceContext,
  getTaskSourceCacheScope,
  buildTaskSourceContextFromRepo
} from '../../../../../../shared/work-items/task-source-context'
import {
  getRepoExecutionHostId,
  parseExecutionHostId
} from '../../../../../../shared/execution-host/execution-host'
import {
  getWorkspaceAttachmentKey,
  getWorkspaceAttachmentUrlScope
} from '../../../../../../shared/workspace-attachments/workspace-attachment-normalization'
import { getWorkspaceAttachments } from '../../../../../../shared/workspace-attachments/workspace-attachments'
import {
  getProvenWorkspaceReferenceIdentity,
  getReferenceUrlPathScope
} from '../../../../../../shared/workspace-attachments/workspace-reference-identity'
import { getWorkspaceAttachmentSourceContext } from './workspace-attachment-source-result'
import type { WorktreeCardPrDisplay } from './worktree-card-pr-display'
import type { HostedReviewProvider } from '../../../../../../shared/source-control/hosted-review/hosted-review-contracts'
import { getProviderRuntimeContextKey } from '@/runtime/hosts/observations/provider-runtime-context'
import { getRuntimeEnvironmentRevision } from '@/runtime/rpc/environment-revisions/runtime-environment-revision'

export type WorkspaceReferenceDetails = {
  stale?: boolean
  title: string
  url: string
  review?: WorktreeCardPrDisplay
  stateName?: string
  stateType?: string
  issueState?: 'open' | 'closed'
}
export type WorkspaceReferenceDetailsMap = Readonly<
  Record<string, WorkspaceReferenceDetails | undefined>
>
export type WorkspaceReferenceRequest = {
  admissionTier?: 'interactive' | 'status' | 'background'
  /** A refresh timer's read: no use of an idle WSL host. */
  background?: boolean
  knownProvider?: HostedReviewProvider
  key: string
  item: WorkspaceAttachment
  workspace: Worktree
  repo?: Repo
  sourceContext: TaskSourceContext | null
}

export function getWorkspaceReferenceRequest(
  item: WorkspaceAttachment,
  workspace: Worktree,
  repo?: Repo,
  runtimeVersion = getWorkspaceReferenceRuntimeVersion(workspace, repo)
): WorkspaceReferenceRequest {
  const sourceContext =
    item.taskSourceContext ??
    (item.type !== 'issue' && repo && item.provider === 'gitlab'
      ? buildTaskSourceContextFromRepo({
          provider: item.provider,
          projectId: workspace.projectId ?? repo.id,
          repo
        })
      : item.provider === 'gitlab'
        ? getWorkspaceAttachmentSourceContext(item.provider, repo, workspace)
        : null)
  return {
    item,
    workspace,
    repo,
    sourceContext,
    key: JSON.stringify([
      getWorkspaceAttachmentKey(item),
      repo
        ? [repo.id, repo.path, getRepoExecutionHostId(repo), repo.gitRemoteIdentity?.canonicalKey]
        : [workspace.hostId, workspace.projectId],
      sourceContext ? getTaskSourceCacheScope(sourceContext) : null,
      sourceContext?.accountLabel ?? null,
      runtimeVersion
    ])
  }
}

export function getWorkspaceReferenceRuntimeVersion(workspace: Worktree, repo?: Repo): string {
  const contexts = getWorkspaceAttachments(workspace).map((item) => item.taskSourceContext?.hostId)
  const hosts = [
    repo ? getRepoExecutionHostId(repo) : workspace.hostId,
    workspace.linkedTaskSourceContext?.hostId,
    ...contexts
  ]
  const environments = hosts
    .map((hostId) => parseExecutionHostId(hostId))
    .flatMap((host) => (host?.kind === 'runtime' ? [host.environmentId] : []))
  return JSON.stringify([
    getProviderRuntimeContextKey(null),
    ...[...new Set(environments)].sort().map((id) => [id, getRuntimeEnvironmentRevision(id)])
  ])
}

export function matchesWorkspaceReferenceUrl(item: WorkspaceAttachment, url: string): boolean {
  return (
    !item.url ||
    getWorkspaceAttachmentUrlScope(item) === getWorkspaceAttachmentUrlScope({ ...item, url })
  )
}

export function matchWorkspaceReferenceReview(
  item: WorkspaceAttachment,
  review: WorktreeCardPrDisplay | null | undefined
): boolean {
  if (
    item.type === 'issue' ||
    !review?.url ||
    item.provider !== review.provider ||
    item.number !== review.number
  ) {
    return false
  }
  const identity = getProvenWorkspaceReferenceIdentity(item)
  if (identity !== undefined) {
    return identity === getProvenWorkspaceReferenceIdentity({ ...item, url: review.url })
  }
  // Without a provable URL, the provider's own namespace/project evidence must name the same
  // repository as the review; a same-number review from another repository must not conflate.
  const identityScope = storedProviderIdentityScope(item)
  const reviewScope = getReferenceUrlPathScope(review.url)
  if (identityScope !== undefined && reviewScope !== undefined) {
    return identityScope === reviewScope
  }
  return matchesWorkspaceReferenceUrl(item, review.url)
}

function storedProviderIdentityScope(item: WorkspaceAttachment): string | undefined {
  const identity = item.taskSourceContext?.providerIdentity
  if (
    !identity ||
    identity.provider !== item.provider ||
    !identity.namespace ||
    !identity.project
  ) {
    return undefined
  }
  return `${identity.namespace}/${identity.project}`.toLowerCase()
}

export function workspaceReferenceReview(
  item: WorkspaceAttachment,
  details: WorkspaceReferenceDetails | undefined
): WorktreeCardPrDisplay | null {
  if (item.provider === 'linear' || item.provider === 'jira' || item.type === 'issue') {
    return null
  }
  if (details?.review) {
    return details.review
  }
  if (item.provider !== 'gitlab' && item.provider !== 'gitea') {
    return null
  }
  return {
    provider: item.provider,
    number: item.number,
    title: item.title ?? '',
    url: item.url
  }
}
