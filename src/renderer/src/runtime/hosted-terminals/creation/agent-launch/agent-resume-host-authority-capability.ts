import type { ResumableTuiAgent } from '../../../../../../shared/agent-session/lifecycle/agent-session-resume'
import type { TuiAgent } from '../../../../../../shared/agent-launch/catalog/tui-agent'
import {
  AGENT_SESSION_DSH_RESUME_RUNTIME_CAPABILITY,
  AGENT_SESSION_OPENCODE2_RESUME_RUNTIME_CAPABILITY
} from '../../../../../../shared/agent-session/lifecycle/resume/agent-session-resume-runtime-capabilities'
import type { RuntimeCapability } from '../../../../../../shared/remote-runtime/protocol/protocol-version'

// New resumable enum members can make older hosts return invalid_argument instead of legacy fallback, killing panes. Probe per-agent capability; exhaustive Record requires an explicit gate or deliberate undefined for additions.
const RESUME_HOST_AUTHORITY_CAPABILITY_BY_AGENT = {
  opencode: undefined,
  opencode2: AGENT_SESSION_OPENCODE2_RESUME_RUNTIME_CAPABILITY,
  dsh: AGENT_SESSION_DSH_RESUME_RUNTIME_CAPABILITY
} satisfies Record<ResumableTuiAgent, RuntimeCapability | undefined>

export function agentResumeHostAuthorityCapability(
  agent: TuiAgent | null | undefined
): RuntimeCapability | undefined {
  if (!agent) {
    return undefined
  }
  return RESUME_HOST_AUTHORITY_CAPABILITY_BY_AGENT[agent]
}
