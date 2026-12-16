import { delimiter, join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createFakeSpawnedChild } from '../../../shared/__fixtures__/fake-spawned-child'
import type * as OpenCodeCliVersionModule from '../../opencode/model-launch/opencode-cli-version'
import type * as LimitsModule from './source-control-generation-limits'
import {
  getOpenCodeCliCapabilities,
  type OpenCodeCliCapabilities
} from '../../../shared/agent-launch/startup/opencode-cli-version'
import { runGenerationRequest } from '../agent-generation-request'
import { discoverCommitMessageModelsLocal } from '../commit-message-text-generation'
import { rememberManagedAgentRelease } from '../../managed-agent-cli/managed-agent-cli-registry'
import { cancelLocalGeneration } from './source-control-generation-lanes'
import { SOURCE_CONTROL_GENERATION_TIMEOUT_MS } from './source-control-generation-limits'

// Host install dirs are searched whatever PATH says, so the user's own install is a stub here.
const lookup = vi.hoisted(() =>
  vi.fn<
    (name: string, options?: { pathEnv?: string | null; signal?: AbortSignal }) => Promise<string>
  >()
)
vi.mock('../../../shared/shell/command-resolution/node-cli-command-async-resolution', () => ({
  resolveCliCommandAsync: lookup
}))

const discoverySpawn = vi.hoisted(() =>
  vi.fn<(input: { binary: string }) => never>(() => {
    throw new Error('spawn stops here')
  })
)
vi.mock('./source-control-agent-launch', () => ({ spawnSourceControlAgent: discoverySpawn }))

// A 3s budget: the deduction scenario below verifies the task deadline fires at the deducted
// remainder in real time; the 60s production budget would outlast the test.
vi.mock('./source-control-generation-limits', async (importOriginal) => {
  const actual = await importOriginal<typeof LimitsModule>()
  return { ...actual, SOURCE_CONTROL_GENERATION_TIMEOUT_MS: 3_000 }
})

// The owned opencode task probes the CLI before spawning it; these tests stub the managed copy,
// so there is no binary behind the path for a real probe to run. The stub keeps one answer per
// test: without it, a probe cached by one it.each case hides the next case's spawn.
const versionProbe = vi.hoisted(() =>
  vi.fn<(probe: { executablePath: string }) => Promise<OpenCodeCliCapabilities>>()
)
vi.mock('../../opencode/model-launch/opencode-cli-version', async (importOriginal) => {
  const actual = await importOriginal<typeof OpenCodeCliVersionModule>()
  return { ...actual, probeOpenCodeCliVersion: versionProbe }
})

const release = join('/managed', 'release')

async function spawnedBinary(
  agentId: 'opencode' | 'opencode2',
  agentCommandOverride?: string
): Promise<string> {
  const spawned: string[] = []
  await runGenerationRequest({
    params: { agentId, model: 'opencode/sonnet', agentCommandOverride },
    prompt: 'Name this chat.',
    target: { kind: 'local', cwd: '/repo', env: { PATH: '/empty', HOME: '/home' } },
    operation: 'conversation-name',
    spawnAgent: (input) => {
      spawned.push(input.binary)
      throw new Error('spawn stops here')
    }
  })
  return spawned[0]
}

describe('managed agent copies in text tasks', () => {
  beforeEach(() => {
    versionProbe.mockResolvedValue(getOpenCodeCliCapabilities('opencode v2.4.3'))
  })

  afterEach(() => {
    vi.useRealTimers()
    rememberManagedAgentRelease('opencode', null)
    rememberManagedAgentRelease('opencode2', null)
    lookup.mockReset()
    discoverySpawn.mockClear()
    versionProbe.mockReset()
  })

  // #53795: chats ran OneTox's copy while naming spawned a bare `opencode2` that PATH lacks.
  it.each([
    ['opencode2', process.platform === 'win32' ? 'opencode.exe' : 'opencode'],
    ['opencode', process.platform === 'win32' ? 'opencode.exe' : 'opencode']
  ] as const)("runs OneTox's %s when the user has none of their own", async (agent, executable) => {
    rememberManagedAgentRelease(agent, release)
    lookup.mockImplementation(async (name) => name)
    expect(await spawnedBinary(agent)).toBe(join(release, executable))
  })

  it("keeps the user's own install", async () => {
    rememberManagedAgentRelease('opencode', release)
    const own = join('/task-home', '.local', 'bin', 'opencode')
    lookup.mockResolvedValue(own)
    expect(await spawnedBinary('opencode')).toBe(own)
  })

  it('stops when canceled during the lookup', async () => {
    rememberManagedAgentRelease('opencode', release)
    const found = Promise.withResolvers<string>()
    lookup.mockReturnValue(found.promise)
    const spawnAgent = vi.fn()
    const run = runGenerationRequest({
      params: { agentId: 'opencode', model: 'opencode/sonnet' },
      prompt: 'Write a commit message.',
      target: { kind: 'local', cwd: '/repo', env: { PATH: '/empty', HOME: '/home' } },
      operation: 'commit-message',
      spawnAgent
    })
    await vi.waitFor(() => expect(lookup).toHaveBeenCalled())
    cancelLocalGeneration('commit-message', '/repo')
    found.resolve('opencode')
    expect(await run).toMatchObject({ canceled: true })
    expect(spawnAgent).not.toHaveBeenCalled()
  })

  it('skips the lookup for a Command setting or without a managed copy', async () => {
    expect(await spawnedBinary('opencode')).toBe('opencode')
    rememberManagedAgentRelease('opencode', release)
    expect(await spawnedBinary('opencode', 'my-opencode')).toBe('my-opencode')
    expect(lookup).not.toHaveBeenCalled()
  })

  // #54240: the model picker probed a bare `opencode2` and reported the CLI missing.
  it("lists models from OneTox's copy when the user has none of their own", async () => {
    rememberManagedAgentRelease('opencode2', release)
    lookup.mockImplementation(async (name) => name)
    await discoverCommitMessageModelsLocal('opencode2', { PATH: '/empty', HOME: '/home' })
    expect(discoverySpawn.mock.calls[0]?.[0].binary).toBe(
      join(release, process.platform === 'win32' ? 'opencode.exe' : 'opencode')
    )
    await discoverCommitMessageModelsLocal('opencode2', undefined, 'my-opencode')
    expect(discoverySpawn.mock.calls[1]?.[0].binary).toBe('my-opencode')
  })

  // Discovery spawns with useCwdForNative: false and shares native results across workspaces;
  // a relative PATH entry must never resolve an executable out of the checkout.
  it('never resolves the discovery binary inside the workspace checkout', async () => {
    rememberManagedAgentRelease('opencode2', release)
    const checkout = join('/checkout', 'repo')
    const pathEnvs: (string | null | undefined)[] = []
    lookup.mockImplementation(async (name, options) => {
      pathEnvs.push(options?.pathEnv)
      return name
    })
    await discoverCommitMessageModelsLocal(
      'opencode2',
      { PATH: ['.', '/empty'].join(delimiter), HOME: '/home' },
      undefined,
      { cwd: checkout }
    )
    expect(pathEnvs.length).toBeGreaterThan(0)
    for (const pathEnv of pathEnvs) {
      expect(pathEnv).not.toContain(checkout)
    }
  })

  it('bounds a stalled managed-binary lookup by the task execution deadline', async () => {
    vi.useFakeTimers()
    rememberManagedAgentRelease('opencode', release)
    let seenSignal: AbortSignal | undefined
    lookup.mockImplementation((_name, options) => {
      seenSignal = options?.signal
      return new Promise<string>(() => {})
    })
    const spawnAgent = vi.fn()
    const run = runGenerationRequest({
      params: { agentId: 'opencode', model: 'opencode/sonnet' },
      prompt: 'Write a commit message.',
      target: { kind: 'local', cwd: '/repo', env: { PATH: '/empty', HOME: '/home' } },
      operation: 'commit-message',
      spawnAgent
    })
    await vi.waitFor(() => expect(lookup).toHaveBeenCalled())
    expect(seenSignal?.aborted).toBe(false)
    await vi.advanceTimersByTimeAsync(SOURCE_CONTROL_GENERATION_TIMEOUT_MS)
    expect(seenSignal?.aborted).toBe(true)
    expect(await run).toMatchObject({ success: false, errorCode: 'timedOut' })
    expect(spawnAgent).not.toHaveBeenCalled()
  })

  it('deducts managed-binary lookup elapsed time from the remaining execution budget', async () => {
    rememberManagedAgentRelease('opencode', release)
    const found = Promise.withResolvers<string>()
    lookup.mockReturnValue(found.promise)
    const child = createFakeSpawnedChild()
    child.kill.mockImplementation(() => {
      queueMicrotask(() => child.emit('close', null, 'SIGTERM'))
      return true
    })
    const spawnAgent = vi.fn(() => child)
    const started = Date.now()
    const run = runGenerationRequest({
      params: { agentId: 'opencode', model: 'opencode/sonnet' },
      prompt: 'Write a commit message.',
      target: { kind: 'local', cwd: '/repo', env: { PATH: '/empty', HOME: '/home' } },
      operation: 'commit-message',
      spawnAgent
    })
    await vi.waitFor(() => expect(lookup).toHaveBeenCalled())
    // The lookup holds two thirds of the budget; the task's deadline must fire at the deducted
    // remainder (before another full budget would elapse), and the message names the whole.
    setTimeout(() => found.resolve('opencode'), 2_000)
    expect(await run).toMatchObject({
      success: false,
      errorCode: 'timedOut',
      error: 'Generation timed out after 3s.',
      errorParams: { seconds: 3 }
    })
    expect(spawnAgent).toHaveBeenCalledTimes(1)
    expect(Date.now() - started).toBeLessThan(5_000)
  })
})
