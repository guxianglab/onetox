import { useAppStateValue } from '@/store/retained-views/app-state-view'
import type {
  AgentDetectionTarget,
  UseDetectedAgentsResult
} from '@/lib/agent-session/launch/inventory/useDetectedAgents'
import { readDetectedAgentsForTarget } from '@/lib/agent-session/launch/inventory/agent-detection-target-inventory'

/** A picker's view of its workspace's agent list: kept across closes. */
export function useAgentMenuDetection(input: {
  acquired: UseDetectedAgentsResult
  detectionTarget: AgentDetectionTarget | undefined
  /** No owner yet: no agents to offer; a later owner publication resumes normal detection. */
  unresolvedTarget: boolean
}): UseDetectedAgentsResult {
  const { acquired, detectionTarget, unresolvedTarget } = input
  // Closing the menu or leaving the workspace must not erase the known inventory.
  const storedIds = useAppStateValue((state) =>
    detectionTarget ? readDetectedAgentsForTarget(state, detectionTarget) : null
  )
  return {
    ...acquired,
    detectedIds: unresolvedTarget ? [] : (acquired.detectedIds ?? storedIds),
    isLoading: !unresolvedTarget && acquired.isLoading
  }
}
