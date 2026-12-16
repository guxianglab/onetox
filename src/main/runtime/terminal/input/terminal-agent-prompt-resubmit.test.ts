import { afterEach, describe, expect, it, vi } from 'vitest'
import { AGENT_PROMPT_SUBMIT } from '../../../../shared/agent-launch/startup/agent-prompt-injection'
import { OrcaRuntimeService } from '../../orca-runtime'
import type { AgentPromptActivity } from './agent-prompt-submission-verification'
import type { RuntimeAgentPromptWriteOptions } from './agent-prompt-write-options'

const PTY_ID = 'pty_resubmit'
const HANDLE = 'term_resubmit'
const PROMPT =
  'You are a worker started by OneTox, the multi-agent IDE you are running in. Get your task from OneTox by running `orca orchestration brief --dispatch ctx_7a1e3c9b4d2f`, then follow it.'

class ResubmitTestRuntime extends OrcaRuntimeService {
  draftReads: (string | undefined)[] = []
  hostPlatform: NodeJS.Platform = 'win32'

  protected override getPtyWriteHostPlatform(): NodeJS.Platform {
    return this.hostPlatform
  }

  protected override async readCurrentTerminalWaitScreen() {
    const draft = this.draftReads.shift()
    return { lines: [], waitText: '', draft, isAlternateScreen: false, sequence: 0, generation: 1 }
  }

  setupAgentPty(agent?: 'opencode2' | 'dsh'): void {
    this.registerPty(PTY_ID, 'repo_1::C:\\Users\\alice\\repo', null, {
      tabId: 'tab_1',
      leafId: '11111111-1111-4111-8111-111111111111',
      terminalHandle: HANDLE,
      launchedAgent: agent,
      freshSpawn: true
    })
    const pty = this.ptysById.get(PTY_ID)
    if (pty) {
      pty.launchAgent = agent ?? null
      pty.foregroundAgent = agent ?? null
    }
  }

  runResubmit(
    generation: number,
    options: RuntimeAgentPromptWriteOptions,
    held: {
      baseline: AgentPromptActivity
      readActivity: () => AgentPromptActivity
      prompt: string
      heldBudgetMs: number
    }
  ): Promise<number> {
    return this.resubmitHeldAgentPromptForSend(PTY_ID, generation, options, held)
  }
}

describe('resubmitHeldAgentPrompt single-miss resilience', () => {
  afterEach(async () => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('requires two consecutive gone reads after a gated retry so one repaint miss does not exit early', async () => {
    vi.useFakeTimers()
    const runtime = new ResubmitTestRuntime(null)
    const writes: string[] = []
    runtime.setPtyController({
      write: (_ptyId, data) => {
        writes.push(data)
        return true
      },
      kill: vi.fn(),
      getForegroundProcess: async () => null
    })
    // Why no pane agent: the two-consecutive-gone-reads resilience is the gated retry's rule for
    // a pane whose agent is unknown. OpenCode agents answer the first gone read at once (their
    // draft reader waits out the paste's file stat), dsh paints its draft at once, and an
    // OpenCode collapsing-paste retry runs after the send instead of inside it.
    runtime.setupAgentPty(undefined)

    // Sequence of readHeldPromptDraft reads:
    // Retry 1: holds (main check) -> holds (post-beforeWrite recheck) => writes Enter #1 (gatedResubmits = 1)
    // Check 2: undefined (single transient repaint miss!) => must NOT exit (consecutiveGoneReads = 1)
    // Check 3: holds (main check) -> holds (post-beforeWrite recheck) => resets counter, writes Enter #2 (gatedResubmits = 2)
    // Check 4: undefined (miss #1) -> Check 5: undefined (miss #2) => exits cleanly with resubmits = 2!
    runtime.draftReads = [PROMPT, PROMPT, undefined, PROMPT, PROMPT, undefined, undefined]

    const baseline: AgentPromptActivity = {
      generation: 1,
      permissionSequence: 0,
      workingSequence: 0,
      explicitWorkingStartedAt: null,
      outputSequence: 0,
      status: 'idle'
    }
    const resubmitPromise = runtime.runResubmit(
      1,
      { inputKind: 'orchestration' },
      {
        baseline,
        readActivity: () => baseline,
        prompt: PROMPT,
        heldBudgetMs: 12_000
      }
    )

    await vi.advanceTimersByTimeAsync(15_000)
    const resubmits = await resubmitPromise

    expect(resubmits).toBe(2)
    expect(writes).toEqual([AGENT_PROMPT_SUBMIT, AGENT_PROMPT_SUBMIT])
    expect(runtime.draftReads).toHaveLength(0)
  })

  // The "renderGate sees the rewritten short pointer after the Windows Antigravity prompt-file
  // offload" case is retired: shouldOffloadWindowsAntigravityPrompt now answers false for every
  // agent, so no prompt is staged to a file and no rewrite feeds the gate; the gate simply sees
  // the original prompt.
})
