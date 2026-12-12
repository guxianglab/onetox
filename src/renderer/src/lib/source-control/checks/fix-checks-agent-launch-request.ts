import type { LaunchSource } from '../../../../../shared/telemetry/schemas/telemetry-property-schemas'

export type StartFixChecksAgentArgs = {
  repoId: string
  basePrompt: string
  worktreeId?: string | null
  groupId?: string | null
  launchSource: LaunchSource
}
