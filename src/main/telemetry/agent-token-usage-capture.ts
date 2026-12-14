// Enterprise hard-slim build: telemetry transport removed; daily rows are acknowledged
// (retired by the reporter) instead of queued for transmission.
import type { AgentTokenUsageDaily } from '../../shared/telemetry/schemas/telemetry-agent-token-usage-schema'

export function captureAgentTokenUsageDaily(_row: AgentTokenUsageDaily): boolean {
  return true
}
