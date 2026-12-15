import { afterEach, expect, it, vi } from 'vitest'
import { detectAgentCommandsOnHost } from './agent-command-detection'
import { detectInstalledAgents } from './installed-agent-detection'

vi.mock('./agent-command-detection', () => ({
  detectAgentCommandsOnHost: vi.fn(async () => new Set(['opencode', 'opencode2', 'gemini']))
}))
vi.mock('./managed-agent-detection', () => ({
  readInstalledManagedAgents: vi.fn(async () => [])
}))

const platform = process.platform
afterEach(() => {
  Object.defineProperty(process, 'platform', { value: platform })
  vi.mocked(detectAgentCommandsOnHost).mockClear()
})

const probed = () => vi.mocked(detectAgentCommandsOnHost).mock.calls[0]?.[0]

it("checks one agent by probing only that agent's commands", async () => {
  await expect(detectInstalledAgents(undefined, { onlyTuiAgent: 'opencode2' })).resolves.toEqual([
    'opencode2'
  ])
  expect(probed()).toEqual(['opencode2'])
})

it('checks one agent on the Windows host even when a legacy caller names a WSL project', async () => {
  Object.defineProperty(process, 'platform', { value: 'win32' })
  await expect(
    detectInstalledAgents({ wslDistro: 'Ubuntu' }, { onlyTuiAgent: 'opencode' })
  ).resolves.toEqual(['opencode'])
  expect(probed()).toEqual(['opencode'])
  // Detection runs on the host now: no guest context goes to the prober.
  expect(vi.mocked(detectAgentCommandsOnHost).mock.calls[0]?.[1]).toBeUndefined()
})
