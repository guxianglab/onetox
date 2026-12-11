import type { ResumableTuiAgent } from '../../agent-session/lifecycle/agent-session-resume'
import { quoteStartupArg, type AgentStartupShell } from './tui-agent-startup-shell'

export function buildAgentResumeLaunchCommand(
  agent: ResumableTuiAgent,
  baseCommand: string,
  resumeArgv: readonly string[],
  shell: AgentStartupShell
): string {
  void agent
  const resumeArgs = resumeArgv
    .slice(1)
    .map((arg) => quoteStartupArg(arg, shell))
    .join(' ')
  return resumeArgs ? `${baseCommand} ${resumeArgs}` : baseCommand
}
