import {
  getLinkedWorkItemSuggestedName,
  getLinkedWorkItemWorkspaceName
} from '../../../../shared/workspace/naming/workspace-name'
import {
  normalizeExecutionHostId,
  type ExecutionHostId
} from '../../../../shared/execution-host/execution-host'
import { shouldApplyWorkspaceSourceAutoName } from '../../../../shared/new-workspace/workspace-source'
import { isWorkspaceLinkedItemSourceContextMatch } from '../../../../shared/workspace-attachments/workspace-linked-item-source-context'
import type { TaskSourceContext } from '../../../../shared/work-items/task-source-context'

import type { JiraIssueKeyCasing } from '../../../../shared/ui-chrome/ui-chrome-types'
import type { LinkedWorkItemSummary } from '@/lib/workspace/creation/new-workspace'

import type { WorkspaceCreationTargetHint } from '@/lib/workspace/creation/project-host-workspace-target'

export type ComposerDecisions = {
  getInitialAutoManagedWorkspaceName: (input: {
    draftName?: string | null
    draftLinkedWorkItem?: LinkedWorkItemSummary | null
    initialName: string
    initialLinkedWorkItem?: LinkedWorkItemSummary | null
    jiraIssueKeyCasing?: JiraIssueKeyCasing
  }) => string
  getMatchingLinkedTaskSourceContext: (
    item: LinkedWorkItemSummary | null | undefined,
    context: TaskSourceContext | null | undefined
  ) => TaskSourceContext | null
  isExplicitWorkspaceNameInput: (input: {
    name: string
    lastAutoName: string
    lookupTextIsQuery?: boolean
  }) => boolean
  resolveInitialWorkspaceRunSeed: (input: InitialWorkspaceRunSeedInput) => {
    projectId: string | null
    hostId: ExecutionHostId | null
    projectHostSetupId: string | null
  }
}

export function isExplicitWorkspaceNameInput({
  name,
  lastAutoName,
  lookupTextIsQuery
}: {
  name: string
  lastAutoName: string
  lookupTextIsQuery?: boolean
}): boolean {
  // Why: a user-authored name must win over linked-item and first-message AI naming.
  return !shouldApplyWorkspaceSourceAutoName({ currentName: name, lastAutoName, lookupTextIsQuery })
}

export function getLinkedWorkItemSeedName(
  item: LinkedWorkItemSummary | null | undefined,
  jiraIssueKeyCasing: JiraIssueKeyCasing | undefined
): string {
  if (!item) {
    return ''
  }
  return (
    getLinkedWorkItemWorkspaceName(item, { jiraIssueKeyCasing })?.seedName ??
    getLinkedWorkItemSuggestedName(item)
  )
}

export function getInitialAutoManagedWorkspaceName({
  draftName,
  draftLinkedWorkItem,
  initialName,
  initialLinkedWorkItem,
  jiraIssueKeyCasing
}: {
  draftName?: string | null
  draftLinkedWorkItem?: LinkedWorkItemSummary | null
  initialName: string
  initialLinkedWorkItem?: LinkedWorkItemSummary | null
  jiraIssueKeyCasing?: JiraIssueKeyCasing
}): string {
  // Why: a prefilled name counts as user input unless it exactly matches the linked-item seed OneTox generated.
  const candidateName = draftName ?? initialName
  const seedName = getLinkedWorkItemSeedName(
    draftLinkedWorkItem ?? initialLinkedWorkItem,
    jiraIssueKeyCasing
  )
  return candidateName && seedName && candidateName === seedName ? candidateName : ''
}

export type InitialWorkspaceRunSeedInput = {
  draftProjectId?: string | null
  draftHostId?: string | null
  draftProjectHostSetupId?: string | null
  initialWorkspaceTarget?: WorkspaceCreationTargetHint | null
  initialTaskSourceContext?: Pick<
    TaskSourceContext,
    'projectId' | 'hostId' | 'projectHostSetupId'
  > | null
}

export function resolveInitialWorkspaceRunSeed({
  draftProjectId,
  draftHostId,
  draftProjectHostSetupId,
  initialWorkspaceTarget,
  initialTaskSourceContext
}: InitialWorkspaceRunSeedInput): {
  projectId: string | null
  hostId: ExecutionHostId | null
  projectHostSetupId: string | null
} {
  // Why: the linked provider account can belong to a different project or host than creation.
  const initialRunTarget = initialWorkspaceTarget ?? initialTaskSourceContext
  return {
    projectId: draftProjectId ?? initialRunTarget?.projectId ?? null,
    hostId: normalizeExecutionHostId(draftHostId ?? initialRunTarget?.hostId),
    projectHostSetupId: draftProjectHostSetupId ?? initialRunTarget?.projectHostSetupId ?? null
  }
}

export function getMatchingLinkedTaskSourceContext(
  item: LinkedWorkItemSummary | null | undefined,
  context: TaskSourceContext | null | undefined
): TaskSourceContext | null {
  return isWorkspaceLinkedItemSourceContextMatch(item, context) ? (context ?? null) : null
}
