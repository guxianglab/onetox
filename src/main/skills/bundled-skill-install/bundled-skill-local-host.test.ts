import { describe, expect, it, vi } from 'vitest'
import { localBundledSkillInput } from './bundled-skill-local-host'

vi.mock('../../preflight/installed-agent-detection', () => ({
  detectInstalledAgentsWithShellPathHydration: vi.fn(async () => ['codex', 'opencode', 'aider'])
}))

function agentsFor(options: Partial<Parameters<typeof localBundledSkillInput>[0]>) {
  return localBundledSkillInput({
    userDataPath: '/data',
    destination: { scope: 'global', homeDirectory: '/home/u' },
    selection: { names: ['orchestration'] },
    ...options
  }).then((input) => input.agents)
}

describe('localBundledSkillInput agents', () => {
  it('plans for the detected agents plus the included one, once each', async () => {
    await expect(agentsFor({})).resolves.toEqual(['opencode'])
    await expect(agentsFor({ includeAgent: 'opencode' })).resolves.toEqual(['opencode'])
    await expect(
      agentsFor({ includeAgent: 'dsh' })
    ).resolves.toEqual(['opencode', 'dsh'])
  })

  it('plans for only the named agents', async () => {
    await expect(agentsFor({ agents: ['opencode'], includeAgent: 'dsh' })).resolves.toEqual([
      'opencode'
    ])
  })
})
