import type { AgentStartupPlanInputs } from '../../../../shared/agent-launch/startup/agent-startup-plan-inputs'

export type WslHostAgentProbe = {
  isWslHost?: boolean
  mounts?: readonly string[]
  homePath?: string
}

export class WslHostWindowsOnlyAgentError extends Error {}

export function resolveWslHostAgentLaunchInputs(
  inputs: AgentStartupPlanInputs,
  _probe?: WslHostAgentProbe | string
): AgentStartupPlanInputs {
  return inputs
}

export function resolveWslHostAgentResumeInputs<T>(
  inputs: T,
  _probe?: WslHostAgentProbe | string
): T {
  return inputs
}
