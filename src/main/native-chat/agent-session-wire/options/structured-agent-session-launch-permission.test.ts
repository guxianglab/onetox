import { expect, it } from 'vitest'
import { ACP_LAUNCH_SPECS } from '../../../acp/launch/acp-launch-registry'
import { acpStructuredAgentDefinition } from '../../../acp/session/acp-structured-agent-definitions'
import { retainedAgentsDeclared } from '../providers/testing/structured-agent-session-adapter-router.test-fixture'
import {
  structuredAgentSessionImmediatePermission,
  structuredAgentSessionLaunchPermission
} from './structured-agent-session-launch-permission'

const record = {
  sessionId: 'tidy-up-1',
  provider: 'opencode2' as const,
  permissionMode: 'full-access' as const
}

// Real retained-agent declarations behind a no-behavior adapter double, like the product registry.
const RETAINED_AGENTS = retainedAgentsDeclared(
  ACP_LAUNCH_SPECS.map((spec) => acpStructuredAgentDefinition(spec))
)

it('reads the ask a tool-free run launches with, not its chat’s full access (#51965)', async () => {
  const deps = { agents: RETAINED_AGENTS, toolFreeSession: (id: string) => id === 'tidy-up-1' }
  await expect(structuredAgentSessionLaunchPermission(deps, record)).resolves.toBe('ask')
  expect(structuredAgentSessionImmediatePermission(deps, record)).toBe('ask')
})

it('keeps an ordinary chat’s full access', async () => {
  const deps = { agents: RETAINED_AGENTS, toolFreeSession: () => false }
  await expect(structuredAgentSessionLaunchPermission(deps, record)).resolves.toBe('full-access')
  expect(structuredAgentSessionImmediatePermission(deps, record)).toBe('full-access')
})
