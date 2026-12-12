import type { ComposerModel } from '../composer-model'

type ComposerSourceContextStateInput = Pick<
  ComposerModel,
  | 'decisions'
  | 'initialLinkedWorkItem'
  | 'initialName'
  | 'initialPrompt'
  | 'initialNote'
  | 'initialTaskSourceContext'
  | 'newWorkspaceDraft'
  | 'persistDraft'
  | 'onRepoIdOverrideChange'
  | 'setInternalRepoId'
  | 'setPendingInitialWorkspaceTarget'
>

import { useCallback, useState } from 'react'
import type { LinkedWorkItemSummary } from '@/lib/workspace/creation/new-workspace'
import type { TaskSourceContext } from '../../../../../shared/work-items/task-source-context'

export function useComposerSourceContextState(input: ComposerSourceContextStateInput) {
  const {
    decisions,
    initialLinkedWorkItem,
    initialName,
    initialPrompt,
    initialNote,
    initialTaskSourceContext,
    newWorkspaceDraft,
    persistDraft,
    onRepoIdOverrideChange,
    setInternalRepoId,
    setPendingInitialWorkspaceTarget
  } = input
  const { getMatchingLinkedTaskSourceContext } = decisions
  const setRepoId = useCallback(
    (value: string) => {
      setPendingInitialWorkspaceTarget(null)
      if (onRepoIdOverrideChange) {
        onRepoIdOverrideChange(value)
      } else {
        setInternalRepoId(value)
      }
    },
    [onRepoIdOverrideChange, setInternalRepoId, setPendingInitialWorkspaceTarget]
  )

  const [name, setName] = useState<string>(
    persistDraft ? (newWorkspaceDraft?.name ?? initialName) : initialName
  )

  const [agentPrompt, setAgentPrompt] = useState<string>(
    persistDraft ? (newWorkspaceDraft?.prompt ?? initialPrompt) : initialPrompt
  )

  const [note, setNote] = useState<string>(
    persistDraft ? (newWorkspaceDraft?.note ?? initialNote ?? '') : (initialNote ?? '')
  )

  const [attachmentPaths, setAttachmentPaths] = useState<string[]>(
    persistDraft ? (newWorkspaceDraft?.attachments ?? []) : []
  )

  const normalizedInitialLinkedWorkItem: LinkedWorkItemSummary | null | undefined =
    initialLinkedWorkItem

  const normalizedDraftLinkedWorkItem: LinkedWorkItemSummary | null | undefined = persistDraft
    ? (newWorkspaceDraft?.linkedWorkItem ?? null)
    : null

  const draftLinkedTaskSourceContext = persistDraft
    ? getMatchingLinkedTaskSourceContext(
        normalizedDraftLinkedWorkItem,
        newWorkspaceDraft?.linkedTaskSourceContext ?? newWorkspaceDraft?.taskSourceContext
      )
    : null

  const initialLinkedTaskSourceContext = getMatchingLinkedTaskSourceContext(
    normalizedInitialLinkedWorkItem,
    initialTaskSourceContext
  )

  const draftLinkedWorkItemSeed = normalizedDraftLinkedWorkItem
  const initialLinkedWorkItemSeed = normalizedInitialLinkedWorkItem

  const linkedWorkItemSeed = persistDraft
    ? (draftLinkedWorkItemSeed ?? initialLinkedWorkItemSeed)
    : initialLinkedWorkItemSeed

  const [linkedWorkItem, setLinkedWorkItem] = useState<LinkedWorkItemSummary | null>(
    () => linkedWorkItemSeed
  )

  const [linkedTaskSourceContext, setLinkedTaskSourceContext] = useState<TaskSourceContext | null>(
    () => draftLinkedTaskSourceContext ?? initialLinkedTaskSourceContext
  )

  const taskSourceContext = linkedTaskSourceContext

  return {
    setRepoId,
    name,
    setName,
    agentPrompt,
    setAgentPrompt,
    note,
    setNote,
    attachmentPaths,
    setAttachmentPaths,
    normalizedInitialLinkedWorkItem,
    normalizedDraftLinkedWorkItem,
    draftLinkedTaskSourceContext,
    initialLinkedTaskSourceContext,
    initialLinkedWorkItemSeed,
    draftLinkedWorkItemSeed,
    linkedWorkItemSeed,
    linkedWorkItem,
    setLinkedWorkItem,
    linkedTaskSourceContext,
    setLinkedTaskSourceContext,
    taskSourceContext
  }
}
