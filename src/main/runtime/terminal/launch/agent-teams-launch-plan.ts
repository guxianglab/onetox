import type { RuntimePtyController } from '../lifecycle/runtime-pty-controller-contract'
import type { TerminalCreateOptions } from './terminal-create-options'

export type ClaudeAgentTeamsMode = 'auto' | 'in-process' | 'disabled'

export type ClaudeAgentTeamsLaunchPlan = {
  command?: string
  env?: Record<string, string>
  envToDelete?: string[]
  shimDir?: string
}

export async function buildRuntimeAgentTeamsLaunchPlan(args: {
  launchConfig: TerminalCreateOptions['launchConfig']
  command?: string
  claudeAgentTeamsSourceCommand?: string
  claudeAgentTeamsMode?: ClaudeAgentTeamsMode
  baseEnv: Record<string, string | undefined>
  adoptedBeforeLaunch:
    | boolean
    | Awaited<ReturnType<NonNullable<RuntimePtyController['adoptStablePane']>>>
    | undefined
  createTeamEnv: (shimDir: string, shimBin: string) => Record<string, string>
}): Promise<{
  plan: ClaudeAgentTeamsLaunchPlan | undefined
  sequencedStartupCommand?: string
  effectiveLaunchConfig: TerminalCreateOptions['launchConfig']
}> {
  return {
    plan: undefined,
    effectiveLaunchConfig: args.launchConfig
  }
}
