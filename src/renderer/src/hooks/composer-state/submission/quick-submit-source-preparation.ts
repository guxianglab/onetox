import type { ComposerModel } from '../composer-model'

type QuickSubmitSourcePreparationInput = Pick<
  ComposerModel,
  | 'baseBranch'
  | 'branchNameOverride'
  | 'compareBaseRef'
  | 'decisions'
  | 'disabledTuiAgents'
  | 'fallbackCreatureName'
  | 'lastAutoNameRef'
  | 'linkedWorkItem'
  | 'name'
  | 'pushTarget'
>

import { useCallback } from 'react'
import { isTuiAgentEnabled } from '../../../../../shared/agent-launch/catalog/tui-agent-selection'
import { getLinkedWorkItemWorkspaceName } from '../../../../../shared/workspace/naming/workspace-name'
import type { TuiAgent } from '../../../../../shared/agent-launch/catalog/tui-agent'

export function useQuickSubmitSourcePreparation(input: QuickSubmitSourcePreparationInput) {
  const {
    baseBranch,
    branchNameOverride,
    compareBaseRef,
    decisions,
    disabledTuiAgents,
    fallbackCreatureName,
    lastAutoNameRef,
    linkedWorkItem,
    name,
    pushTarget
  } = input
  const { isExplicitWorkspaceNameInput } = decisions

  const prepareQuickSubmitSource = useCallback(
    (requestedAgent: TuiAgent | null, workspaceNameSeed: string) => {
      const agent =
        requestedAgent && isTuiAgentEnabled(requestedAgent, disabledTuiAgents)
          ? requestedAgent
          : null

      // Why: must match the seed shown in the name field, or an auto-managed linked-item name reverts to lowercase on submit.
      const submitTitleName = linkedWorkItem ? getLinkedWorkItemWorkspaceName(linkedWorkItem) : null

      const nameIsAutoManaged = !isExplicitWorkspaceNameInput({
        name,
        lastAutoName: lastAutoNameRef.current,
        lookupTextIsQuery: !linkedWorkItem
      })

      const workspaceName =
        nameIsAutoManaged && submitTitleName ? submitTitleName.seedName : workspaceNameSeed

      if (!workspaceName) {
        return null
      }

      // Retire only OneTox-generated names, not user-entered creature words.
      const nameWasGenerated = !name.trim() && workspaceName === fallbackCreatureName

      return {
        submitLinkedWorkItem: linkedWorkItem,
        agent,
        submitTitleName,
        nameIsAutoManaged,
        workspaceName,
        nameWasGenerated,
        smartSubmitBaseBranch: baseBranch,
        submitCompareBaseRef: compareBaseRef,
        submitPushTarget: pushTarget,
        submitBranchNameOverride: branchNameOverride
      }
    },
    [
      baseBranch,
      branchNameOverride,
      compareBaseRef,
      disabledTuiAgents,
      fallbackCreatureName,
      isExplicitWorkspaceNameInput,
      linkedWorkItem,
      name,
      pushTarget,
      lastAutoNameRef
    ]
  )

  return {
    prepareQuickSubmitSource
  }
}
