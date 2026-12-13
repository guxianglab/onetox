import type { Automation } from '../../../../../shared/automations/automation-definition'
import type { AutomationCapturedOwner } from '../hosts/automation-captured-owner'
import type { AutomationCreateDestination } from './automation-create-destination'

export function isSameAutomationWorkspace(
  automation: Automation,
  draft: Pick<Automation, 'projectId' | 'workspaceId' | 'workspaceMode'>
): boolean {
  return (
    automation.projectId === draft.projectId &&
    automation.workspaceMode === draft.workspaceMode &&
    (automation.workspaceId ?? '') === (draft.workspaceId ?? '')
  )
}

/** A saved target was an `ssh:` host repair. The `ssh:` execution-host variant is gone from this client, so no recorded context can be reused and every edit re-derives its run context. */
export function recordedAutomationRunContext(
  _automation: Automation | null,
  _captured: AutomationCapturedOwner,
  _destination: AutomationCreateDestination
): null {
  return null
}
