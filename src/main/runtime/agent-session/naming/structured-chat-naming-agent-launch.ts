import type { AgentSessionRecord } from '../../../../shared/agent-session/lifecycle/agent-session-record'
import { requireLegacyAgentSessionAccountHome } from '../../../../shared/agent-session/lifecycle/accounts/agent-session-account-home'
import type { resolveTuiAgentLaunchEnv } from '../../../../shared/agent-launch/choices/tui-agent-launch-defaults'
import { acpLaunchSpecFor } from '../../../acp/launch/acp-launch-registry'
import type { CommitMessageGenerationTarget } from '../../../text-generation/source-control-text-generation-types'

/** Default naming follows the native account binding; explicit recipes retain CLI routing. */
export async function chatNamingAgentTarget(
  record: AgentSessionRecord,
  cwd: string,
  resolveEnvironment: (agent: string) => Promise<Record<string, string>>,
  _settings: Parameters<typeof resolveTuiAgentLaunchEnv>[1]
): Promise<CommitMessageGenerationTarget> {
  let env = await resolveEnvironment(record.provider)
  const spec = acpLaunchSpecFor(record.provider)
  if (spec) {
    env = spec.account.environment(record.accountHome, env)
    const deleted = spec.scrubEnvironment?.(env, process.env) ?? []
    const targetEnv: NodeJS.ProcessEnv = { ...env }
    for (const key of deleted) {
      targetEnv[key] = undefined
    }
    return { kind: 'local', cwd, env: targetEnv }
  }
  const home = requireLegacyAgentSessionAccountHome(record.accountHome)
  return { kind: 'local', cwd, env: { ...env, [home.variable]: home.path } }
}
