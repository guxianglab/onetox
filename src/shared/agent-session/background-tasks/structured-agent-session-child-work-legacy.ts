// Derive legacy tasks/settledTasks/subagents from host views so old/new readers agree while retaining each lane's original IDs.
// Remove the wire bridge only when MIN_COMPATIBLE_RUNTIME_CLIENT_VERSION exceeds protocol 3, when
// agent-session.background-task-child-views.v1 first shipped: remove structuredChildWorkLegacyTasks,
// summary backgroundTasks, channel tasks/settledTasks and withoutChildViews together. New child facts must serve old readers until then.
// structuredChildWorkLegacySubagents is in-app, not wire; retain it until AgentStatusEntry.subagents readers use children.

import type { StructuredAgentId } from '../lifecycle/provider-handles/agent-session-provider-handle'
import {
  projectAgentChildWorkLegacyBackgroundTasks,
  projectAgentChildWorkLegacySubagents,
  type AgentChildWorkLegacyBackgroundProjection
} from '../../agent-status/child-work/agent-status-child-work-projection'
import type { AgentChildWorkView } from '../../agent-status/child-work/agent-status-child-work-view'
import type { AgentSubagentSnapshot } from '../../agent-status/contracts/agent-status-subagent-snapshot'

export function structuredChildWorkLegacyTasks(
  views: readonly AgentChildWorkView[],
  _provider: StructuredAgentId
): AgentChildWorkLegacyBackgroundProjection {
  return projectAgentChildWorkLegacyBackgroundTasks(views)
}

export function structuredChildWorkLegacySubagents(
  views: readonly AgentChildWorkView[],
  _provider: StructuredAgentId
): AgentSubagentSnapshot[] | undefined {
  return projectAgentChildWorkLegacySubagents(views)
}
