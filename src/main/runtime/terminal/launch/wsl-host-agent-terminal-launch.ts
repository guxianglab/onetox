import type { AgentStartupPlanInputs } from '../../../../shared/agent-launch/startup/agent-startup-plan-inputs'

export type WslHostAgentProbe = {
  isWslHost?: boolean
  mounts?: readonly string[]
  homePath?: string
}

export class WslHostWindowsOnlyAgentError extends Error {}

export function resolveWslHostAgentLaunchInputs(
  inputs: AgentStartupPlanInputs,
  _probe?: WslHostAgentProbe
): AgentStartupPlanInputs {
  return inputs
}
