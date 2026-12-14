import { isWorktreeRetiredByRemoval } from '../../../../shared/worktree/removal/removal-visibility'
import { useAppStore } from '@/store'
import { getPaletteWorktreeExecutionHostId } from '@/lib/workspace/search/palette-repo-resolution'
import { getWorkspaceAttachments } from '../../../../shared/workspace-attachments/workspace-attachments'
import {
  getProvenWorkspaceReferenceIdentity,
  parseWorkspaceReferenceUrl
} from '../../../../shared/workspace-attachments/workspace-reference-identity'
import {
  getLinkedWorkItemWorkspaceName,
  getLinkedWorkItemSuggestedName
} from '../../../../shared/workspace/naming/workspace-name'
import type { LinkedWorkItemSummary } from '@/lib/workspace/creation/new-workspace'

import type { Worktree } from '../../../../shared/worktree/types'
import {
  haveConflictingTaskSourceAccounts,
  type TaskSourceContext
} from '../../../../shared/work-items/task-source-context'
import type { CmdJTaskSearchResult } from './task-search-results'

function sourceMatches(source: TaskSourceContext, target: TaskSourceContext): boolean {
  if (source.provider !== target.provider || source.hostId !== target.hostId) {
    return false
  }
  return !haveConflictingTaskSourceAccounts(source, target)
}

export function findCmdJTaskWorkspace(
  result: CmdJTaskSearchResult,
  workspaces: readonly Worktree[]
): Worktree | undefined {
  let identity: string | undefined
  try {
    identity = getProvenWorkspaceReferenceIdentity(
      parseWorkspaceReferenceUrl(result.task.issue.url, result.task.provider)
    )
  } catch {
    return undefined
  }
  if (!identity) {
    return undefined
  }
  return workspaces
    .filter((workspace) => !workspace.isArchived && !isWorktreeRetiredByRemoval(workspace))
    .find((workspace) =>
      getWorkspaceAttachments(workspace).some((item) => {
        if (
          item.provider !== result.task.provider ||
          getProvenWorkspaceReferenceIdentity(item) !== identity
        ) {
          return false
        }
        // Legacy links have no source owner, so only their own execution host is safe.
        return item.taskSourceContext
          ? sourceMatches(item.taskSourceContext, result.sourceContext)
          : (getPaletteWorktreeExecutionHostId(workspace) ?? 'local') ===
              result.sourceContext.hostId
      })
    )
}

export function openCmdJTask(result: CmdJTaskSearchResult, createWorkspace = false): void {
  const state = useAppStore.getState()
  state.closeModal()
  const task = result.task
  if (createWorkspace) {
    const linkedWorkItem: LinkedWorkItemSummary = {
      provider: task.provider,
      type: 'issue',
      number: task.issue.number,
      title: task.issue.title,
      url: task.issue.url,
      ...(task.issue.repoId
        ? {
            repoId: task.issue.repoId
          }
        : {})
    }
    queueMicrotask(() =>
      useAppStore.getState().openModal('new-workspace-composer', {
        linkedWorkItem,
        prefilledName:
          getLinkedWorkItemWorkspaceName(linkedWorkItem)?.seedName ??
          getLinkedWorkItemSuggestedName(linkedWorkItem),
        initialRepoId: result.initialRepoId,
        taskSourceContext: result.sourceContext,
        telemetrySource: 'command_palette'
      })
    )
    return
  }
  state.openTaskPage(
    {
      taskSource: task.provider,
      ...(result.initialRepoId ? { preselectedRepoId: result.initialRepoId } : {}),
      openGitLabWorkItem: task.issue,
      openGitLabSourceContext: result.sourceContext
    },
    { recordTasksInteraction: false }
  )
}
