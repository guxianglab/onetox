import type { AgentHookTarget } from '../../../shared/agent-hook-listener/configuration/agent-hook-types'
import {
  extractExecutableToken,
  isSafeOverrideExecutableToken
} from '../../../shared/agent-launch/installation/managed-agent-command-token'
import { MANAGED_AGENT_HOOK_TARGETS } from '../../../shared/agent-hook-listener/configuration/managed-agent-hook-targets'
import { normalizeDisabledTuiAgents } from '../../../shared/agent-launch/catalog/tui-agent-selection'
import type { GlobalSettings } from '../../../shared/settings/global-settings-types'
import type { TuiAgentDetectionCommand } from '../../../shared/agent-launch/catalog/tui-agent-detection-commands'

export type ManagedHookDetectionSettings = Partial<
  Pick<GlobalSettings, 'agentCmdOverrides' | 'disabledTuiAgents' | 'agentStatusHooksEnabled'>
> | null

export function buildManagedHookDetectionCommands(
  settings: ManagedHookDetectionSettings,
  platform: NodeJS.Platform
): TuiAgentDetectionCommand[] {
  const disabled = new Set(normalizeDisabledTuiAgents(settings?.disabledTuiAgents))
  return MANAGED_AGENT_HOOK_TARGETS.filter((target) => !disabled.has(target.tuiAgent)).flatMap(
    (target) => {
      const commands = new Set(target.executableCandidates)
      const override = extractExecutableToken(settings?.agentCmdOverrides?.[target.tuiAgent], {
        platform
      })
      if (override && isSafeOverrideExecutableToken(override)) {
        commands.add(override)
      }
      return [...commands].map((cmd) => ({
        id: target.tuiAgent,
        cmd
      }))
    }
  )
}

export function detectedManagedHookAgents(values: unknown): AgentHookTarget[] {
  if (!Array.isArray(values)) {
    return []
  }
  const detected = new Set(values.filter((value): value is string => typeof value === 'string'))
  return MANAGED_AGENT_HOOK_TARGETS.filter((target) => detected.has(target.tuiAgent)).map(
    (target) => target.agent
  )
}
