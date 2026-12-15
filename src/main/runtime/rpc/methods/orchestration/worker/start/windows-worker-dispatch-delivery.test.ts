import { afterEach, describe, expect, it, vi } from 'vitest'
import type { AgentLaunchModeReceipt } from '../../../../../../../shared/agent-launch/contracts/agent-launch-intent'
import {
  buildAgentStartupPlan,
  type AgentStartupPlan
} from '../../../../../../../shared/agent-launch/startup/tui-agent-startup'
import { planStartupWithPromptCandidate } from '../../../../../../../shared/agent-launch/startup/startup-line-prompt-carry'
import { tokenizeStartupCommand } from '../../../../../../../shared/agent-launch/startup/tui-agent-startup-shell'
import * as appEnvironment from '../../../../../../../shared/app-lifecycle/app-environment'
import { buildWindowsDispatchBriefPointer } from '../../../../../../../shared/orchestration/workers/dispatch-brief-pointer'
import { ORCA_DISPATCH_PROMPT_LEAD_LINE } from '../../../../../../../shared/orchestration/workers/orca-dispatch-status-prompt'
import { OrcaRuntimeService } from '../../../../../orca-runtime'
import { OrchestrationDb } from '../../../../../orchestration/db/orchestration-db'
import { buildDispatchPreamble } from '../../../../../orchestration/workers/launch/worker-dispatch-preamble'
import { createWorkerLaunchReceipt } from './launch/worker-launch-preferences'
import { resolveWindowsWorkerStartupPrompt } from './launch/windows-worker-startup-prompt'
import { createCarriedWorkerReadiness } from './readiness/carried-worker-readiness'
import { deliverWorkerDispatchPreamble } from './readiness/deliver-worker-dispatch-preamble'
import { deliverAndSettleWorkerStartReadiness } from './readiness/worker-start-readiness-settlement'
import { cancelWorkerStartWait } from './readiness/worker-start-waits'
import { EXISTING_WORKTREE_SETUP } from './placement/worker-start-agent-placement'
import type { WorkerEffect } from './placement/worker-placement-topology'

const FIXED_TEST_TIME_MS = 1_767_225_600_000

const DISPATCH_ID = 'ctx_7a1e3c9b4d2f'
const EXPECTED_POINTER =
  'You are a worker started by Orca, the multi-agent IDE you are running in. Get your task from Orca by running `orca orchestration brief --dispatch ctx_7a1e3c9b4d2f`, then follow it.'
const EXPECTED_DEV_POINTER =
  'You are a worker started by Orca, the multi-agent IDE you are running in. Get your task from Orca by running `orca-dev orchestration brief --dispatch ctx_7a1e3c9b4d2f`, then follow it.'

const TERMINAL_MODE: AgentLaunchModeReceipt = {
  mode: 'terminal',
  preferred: 'terminal',
  reason: 'requested',
  detail: 'Terminal launch selected.'
}

function makeWindowsStore(overrides?: {
  terminalWindowsShell?: string
  connectionId?: string | null
  worktreePath?: string
  projectRuntimeKind?: 'windows-host' | 'wsl'
}) {
  const worktreePath = overrides?.worktreePath ?? 'C:\\Users\\alice\\repo'
  const connectionId = overrides?.connectionId ?? null
  const repo = {
    id: 'repo_1',
    path: worktreePath,
    displayName: 'repo',
    connectionId,
    ...(overrides?.projectRuntimeKind
      ? {
          executionRuntime:
            overrides.projectRuntimeKind === 'wsl'
              ? { kind: 'wsl' as const, distro: 'Ubuntu' }
              : { kind: 'windows-host' as const }
        }
      : {})
  }
  return {
    getSettings: () => ({
      workspaceDir: 'C:\\Users\\alice\\workspaces',
      nestWorkspaces: false,
      refreshLocalBaseRefOnWorktreeCreate: false,
      branchPrefix: '',
      branchPrefixCustom: '',
      ...(overrides?.terminalWindowsShell
        ? { terminalWindowsShell: overrides.terminalWindowsShell }
        : {})
    }),
    getRepo: () => repo,
    getRepos: () => [repo],
    getFolderWorkspace: () => null,
    getWorktreeMeta: () => undefined,
    getAllWorktreeMeta: () => ({}),
    getGitHubCache: () => ({})
  }
}

describe('Windows worker dispatch brief pointer launch and delivery', () => {
  const openDbs: OrchestrationDb[] = []
  const activeWaits: string[] = []

  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
    while (activeWaits.length > 0) {
      const dispatchId = activeWaits.pop()
      if (dispatchId) {
        cancelWorkerStartWait(dispatchId)
      }
    }
    while (openDbs.length > 0) {
      openDbs.pop()?.close()
    }
  })

  it('builds the exact one-line pointer with intact backticks and quotes it safely for PowerShell and cmd.exe', () => {
    expect(buildWindowsDispatchBriefPointer(DISPATCH_ID, 'orca')).toBe(EXPECTED_POINTER)
    expect(buildWindowsDispatchBriefPointer(DISPATCH_ID, 'orca-dev')).toBe(EXPECTED_DEV_POINTER)

    for (const agent of ['opencode2', 'opencode'] as const) {
      for (const shell of ['powershell', 'cmd'] as const) {
        const offered = planStartupWithPromptCandidate(
          {
            agent,
            cmdOverrides: {},
            platform: 'win32',
            shell,
            suppressStartupUpdatePrompt: true
          },
          EXPECTED_POINTER,
          { provesAgentInFront: true }
        )

        expect(offered.promptCarried).toBe(true)
        const plan: AgentStartupPlan | null = offered.plan
        expect(plan).not.toBeNull()
        expect(plan?.followupPrompt).toBeNull()

        // PowerShell must single-quote the prompt so backticks are never treated as escapes.
        if (shell === 'powershell') {
          expect(plan!.launchCommand).toContain(`'${EXPECTED_POINTER}'`)
          expect(plan!.launchCommand).not.toContain(`"${EXPECTED_POINTER}"`)
        } else {
          expect(plan!.launchCommand).toContain(`"${EXPECTED_POINTER}"`)
        }

        const tokenized = tokenizeStartupCommand(plan!.launchCommand, shell)
        expect(tokenized.ok).toBe(true)
        if (tokenized.ok) {
          expect(tokenized.tokens).toContain(EXPECTED_POINTER)
          const promptIndex = tokenized.tokens.indexOf(EXPECTED_POINTER)
          expect(tokenized.spans[promptIndex]?.divergesFromShell).toBe(false)
        }
      }
    }

    // dsh reads its prompt from stdin after start: the pointer cannot ride the launch line,
    // so the offer declines the carry. The with-prompt plan parks the pointer as the post-start
    // followup paste and the offered plan stays the bare launch.
    const dshOffered = planStartupWithPromptCandidate(
      {
        agent: 'dsh',
        cmdOverrides: {},
        platform: 'win32',
        shell: 'powershell',
        suppressStartupUpdatePrompt: true
      },
      EXPECTED_POINTER,
      { provesAgentInFront: true }
    )
    expect(dshOffered.promptCarried).toBe(false)
    expect(dshOffered.plan).not.toBeNull()
    expect(dshOffered.plan?.followupPrompt).toBeNull()
    expect(dshOffered.plan?.launchCommand).not.toContain('orchestration brief')
    const dshWithPrompt = buildAgentStartupPlan({
      agent: 'dsh',
      prompt: EXPECTED_POINTER,
      cmdOverrides: {},
      platform: 'win32',
      shell: 'powershell',
      allowEmptyPromptLaunch: true,
      suppressStartupUpdatePrompt: true
    })
    expect(dshWithPrompt?.followupPrompt).toBe(EXPECTED_POINTER)
    expect(dshWithPrompt?.launchCommand).not.toContain('orchestration brief')
  })

  it('resolves startupPrompt only for fresh native Windows launches of launch-arg-capable agents', async () => {
    const baseRuntime = (
      storeOverrides?: Parameters<typeof makeWindowsStore>[0]
    ): Parameters<typeof resolveWindowsWorkerStartupPrompt>[0]['runtime'] => {
      const store = makeWindowsStore(storeOverrides)
      const runtime = new OrcaRuntimeService(null)
      vi.spyOn(runtime, 'requireStore').mockReturnValue(
        // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: test fixture supplies only the store methods read by resolveWindowsWorkerStartupPrompt.
        store as unknown as ReturnType<OrcaRuntimeService['requireStore']>
      )
      vi.spyOn(runtime, 'showManagedWorktree').mockResolvedValue(
        // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: test fixture supplies the managed worktree fields read by resolveWindowsWorkerStartupPrompt.
        {
          id: 'repo_1::C:\\Users\\alice\\repo',
          repoId: 'repo_1',
          path: storeOverrides?.worktreePath ?? 'C:\\Users\\alice\\repo'
        } as Awaited<ReturnType<OrcaRuntimeService['showManagedWorktree']>>
      )
      vi.spyOn(runtime, 'showRepo').mockResolvedValue(
        // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: test fixture supplies the repo fields read by resolveWindowsWorkerStartupPrompt.
        store.getRepo() as unknown as Awaited<ReturnType<OrcaRuntimeService['showRepo']>>
      )
      return runtime
    }

    // Fresh native Windows launch for claude (packaged build -> orca, dev build -> orca-dev)
    vi.spyOn(appEnvironment, 'hasAppEnvironment').mockReturnValue(true)
    vi.spyOn(appEnvironment, 'getAppEnvironment').mockReturnValue({
      ...appEnvironment.getAppEnvironment(),
      isPackaged: () => true
    })
    await expect(
      resolveWindowsWorkerStartupPrompt({
        runtime: baseRuntime(),
        dispatchId: DISPATCH_ID,
        agent: 'opencode',
        mode: TERMINAL_MODE,
        reusesTerminal: false,
        retainedChat: false,
        resolvedWorktree: { id: 'repo_1::C:\\Users\\alice\\repo', repoId: 'repo_1' },
        creationTarget: undefined,
        devMode: false,
        platform: 'win32'
      })
    ).resolves.toBe(EXPECTED_POINTER)

    await expect(
      resolveWindowsWorkerStartupPrompt({
        runtime: baseRuntime(),
        dispatchId: DISPATCH_ID,
        agent: 'opencode',
        mode: TERMINAL_MODE,
        reusesTerminal: false,
        retainedChat: false,
        resolvedWorktree: { id: 'repo_1::C:\\Users\\alice\\repo', repoId: 'repo_1' },
        creationTarget: undefined,
        devMode: true,
        platform: 'win32'
      })
    ).resolves.toBe(EXPECTED_DEV_POINTER)

    // OpenCode 2 is flag-prompt-capable: a fresh native Windows launch carries the pointer in argv
    await expect(
      resolveWindowsWorkerStartupPrompt({
        runtime: baseRuntime(),
        dispatchId: DISPATCH_ID,
        agent: 'opencode2',
        mode: TERMINAL_MODE,
        reusesTerminal: false,
        retainedChat: false,
        resolvedWorktree: { id: 'repo_1::C:\\Users\\alice\\repo', repoId: 'repo_1' },
        creationTarget: undefined,
        devMode: false,
        platform: 'win32'
      })
    ).resolves.toBe(EXPECTED_POINTER)

    // stdin-after-start agent (dsh) launches bare and receives pointer via paste
    await expect(
      resolveWindowsWorkerStartupPrompt({
        runtime: baseRuntime(),
        dispatchId: DISPATCH_ID,
        agent: 'dsh',
        mode: TERMINAL_MODE,
        reusesTerminal: false,
        retainedChat: false,
        resolvedWorktree: { id: 'repo_1::C:\\Users\\alice\\repo', repoId: 'repo_1' },
        creationTarget: undefined,
        devMode: false,
        platform: 'win32'
      })
    ).resolves.toBeUndefined()

    // Reused terminal uses paste path, not argv
    await expect(
      resolveWindowsWorkerStartupPrompt({
        runtime: baseRuntime(),
        dispatchId: DISPATCH_ID,
        agent: 'opencode',
        mode: TERMINAL_MODE,
        reusesTerminal: true,
        retainedChat: false,
        resolvedWorktree: { id: 'repo_1::C:\\Users\\alice\\repo', repoId: 'repo_1' },
        creationTarget: undefined,
        devMode: false,
        platform: 'win32'
      })
    ).resolves.toBeUndefined()

    // Non-Windows platforms (macOS, Linux), WSL, and SSH stay unchanged (undefined)
    for (const nonWindowsPlatform of ['darwin', 'linux'] as const) {
      await expect(
        resolveWindowsWorkerStartupPrompt({
          runtime: baseRuntime(),
          dispatchId: DISPATCH_ID,
          agent: 'opencode',
          mode: TERMINAL_MODE,
          reusesTerminal: false,
          retainedChat: false,
          resolvedWorktree: { id: 'repo_1::C:\\Users\\alice\\repo', repoId: 'repo_1' },
          creationTarget: undefined,
          devMode: false,
          platform: nonWindowsPlatform
        })
      ).resolves.toBeUndefined()
    }

    // WSL UNC path
    await expect(
      resolveWindowsWorkerStartupPrompt({
        runtime: baseRuntime({ worktreePath: '\\\\wsl$\\Ubuntu\\home\\alice\\repo' }),
        dispatchId: DISPATCH_ID,
        agent: 'opencode',
        mode: TERMINAL_MODE,
        reusesTerminal: false,
        retainedChat: false,
        resolvedWorktree: {
          id: 'repo_1::\\\\wsl$\\Ubuntu\\home\\alice\\repo',
          repoId: 'repo_1'
        },
        creationTarget: undefined,
        devMode: false,
        platform: 'win32'
      })
    ).resolves.toBeUndefined()

    // WSL default shell
    await expect(
      resolveWindowsWorkerStartupPrompt({
        runtime: baseRuntime({ terminalWindowsShell: 'wsl.exe' }),
        dispatchId: DISPATCH_ID,
        agent: 'opencode',
        mode: TERMINAL_MODE,
        reusesTerminal: false,
        retainedChat: false,
        resolvedWorktree: { id: 'repo_1::C:\\Users\\alice\\repo', repoId: 'repo_1' },
        creationTarget: undefined,
        devMode: false,
        platform: 'win32'
      })
    ).resolves.toBeUndefined()

    // The SSH remote repo case rode the trimmed SSH launch-target handling: the launch runtime
    // resolution no longer branches on a legacy repo's connectionId (the folder-workspace row is
    // the connection source now), so such rows resolve like any other native Windows launch.
  })

  it('pastes only the single-line pointer (no lead line) on native Windows reused/stdin terminals, and leaves non-Windows byte-for-byte unchanged', async () => {
    const db = new OrchestrationDb(':memory:')
    openDbs.push(db)
    const run = db.createRun({
      objective: 'Delivery test',
      coordinatorHandle: 'term_coord',
      coordinatorPaneKey: 'tab_c:leaf_c'
    })
    const started = db.createStartingWorkerDispatch({
      creator: { kind: 'terminal', handle: 'term_coord', paneKey: 'tab_c:leaf_c' },
      maxDepth: 4,
      taskSpec: 'Implement feature X\nLine 2',
      taskRunId: run.id,
      startOptions: { agent: 'opencode2' },
      runtimeEpoch: 'epoch_1'
    })
    const { task, dispatch } = started
    db.prepareStartingWorkerAuthority({
      dispatchId: dispatch.id,
      handle: 'term_worker',
      paneKey: 'tab_w:leaf_w',
      processIncarnation: 'inc_1',
      worktreeId: 'repo_1::wt',
      effects: [],
      setupState: 'not_applicable',
      terminalOwnership: 'created'
    })

    const runtime = new OrcaRuntimeService(null)
    runtime.setOrchestrationDb(db)
    const sentCalls: { prompt: string; leadLine: string | undefined }[] = []
    vi.spyOn(runtime, 'sendTerminalAgentPrompt').mockImplementation(
      async (handle, prompt, options) => {
        sentCalls.push({ prompt, leadLine: options?.leadLine })
        return { handle, accepted: true, bytesWritten: prompt.length }
      }
    )

    // Native Windows paste path (reused terminal / stdin-after-start like dsh)
    vi.spyOn(runtime, 'getTerminalOrchestrationCliTarget').mockReturnValue({
      cliCommand: 'orca',
      runsOnNativeWindows: true
    })
    await deliverWorkerDispatchPreamble({
      runtime,
      db,
      structuredSession: null,
      terminalHandle: 'term_worker',
      dispatchId: dispatch.id,
      dispatchDepth: dispatch.depth,
      runId: run.id,
      taskId: task.id,
      taskSpec: task.spec,
      coordinatorHandle: 'term_coord',
      devMode: false,
      requestId: 'req_win',
      launchedAgent: 'opencode2'
    })
    expect(sentCalls).toHaveLength(1)
    expect(sentCalls[0].prompt).toBe(buildWindowsDispatchBriefPointer(dispatch.id, 'orca'))
    expect(sentCalls[0].leadLine).toBeUndefined()

    // Non-Windows (macOS / Linux / WSL / SSH): output is byte-for-byte identical to buildDispatchPreamble
    const expectedNonWindowsPreamble = buildDispatchPreamble({
      canDispatchSubWorkers: dispatch.depth < runtime.getNestedWorkerMaxDepth(),
      taskId: task.id,
      dispatchId: dispatch.id,
      taskSpec: task.spec,
      coordinatorHandle: 'term_coord',
      workerHandle: 'term_worker',
      devMode: false,
      cliCommand: 'orca',
      runsOnNativeWindows: false,
      unreadMail: false
    })
    vi.spyOn(runtime, 'getTerminalOrchestrationCliTarget').mockReturnValue({
      cliCommand: 'orca',
      runsOnNativeWindows: false
    })
    await deliverWorkerDispatchPreamble({
      runtime,
      db,
      structuredSession: null,
      terminalHandle: 'term_worker',
      dispatchId: dispatch.id,
      dispatchDepth: dispatch.depth,
      runId: run.id,
      taskId: task.id,
      taskSpec: task.spec,
      coordinatorHandle: 'term_coord',
      devMode: false,
      requestId: 'req_posix',
      launchedAgent: 'opencode'
    })
    expect(sentCalls).toHaveLength(2)
    expect(sentCalls[1].prompt).toBe(expectedNonWindowsPreamble)
    expect(sentCalls[1].leadLine).toBe(ORCA_DISPATCH_PROMPT_LEAD_LINE)
  })

  it('skips PTY paste on fresh launch-arg delivery and settles ready on the brief fetch', async () => {
    vi.useFakeTimers()
    vi.setSystemTime(FIXED_TEST_TIME_MS)
    const db = new OrchestrationDb(':memory:')
    openDbs.push(db)
    const run = db.createRun({
      objective: 'Fresh launch delivery',
      coordinatorHandle: 'term_coord',
      coordinatorPaneKey: 'tab_c:leaf_c'
    })
    const started = db.createStartingWorkerDispatch({
      creator: { kind: 'terminal', handle: 'term_coord', paneKey: 'tab_c:leaf_c' },
      maxDepth: 4,
      taskSpec: 'Verify fresh launch arg delivery',
      taskRunId: run.id,
      startOptions: { agent: 'opencode' },
      runtimeEpoch: 'epoch_1'
    })
    const { task, dispatch } = started
    db.prepareStartingWorkerAuthority({
      dispatchId: dispatch.id,
      handle: 'term_worker',
      paneKey: 'tab_w:leaf_w',
      processIncarnation: 'inc_1',
      worktreeId: 'repo_1::C:\\Users\\alice\\repo',
      effects: [],
      setupState: 'not_applicable',
      terminalOwnership: 'created'
    })

    const runtime = new OrcaRuntimeService(null)
    runtime.setOrchestrationDb(db)
    const sendSpy = vi.spyOn(runtime, 'sendTerminalAgentPrompt')
    vi.spyOn(runtime, 'getTerminalPromptRequestBinding').mockReturnValue({
      ptyId: 'pty_1',
      processIncarnation: 'inc_1',
      generation: 1
    })

    const carried = createCarriedWorkerReadiness({
      runtime,
      db,
      dispatchId: dispatch.id,
      handle: 'term_worker',
      agent: 'opencode',
      requestId: 'req_carried'
    })
    const effects: WorkerEffect[] = []
    const settlePromise = deliverAndSettleWorkerStartReadiness({
      runtime,
      db,
      run,
      task,
      dispatchId: dispatch.id,
      dispatchDepth: dispatch.depth,
      structuredSession: null,
      terminalHandle: 'term_worker',
      coordinatorHandle: 'term_coord',
      devMode: false,
      requestId: 'req_carried',
      agent: 'opencode',
      launchedAgent: 'opencode',
      startupPromptCarried: true,
      carriedPromptDelivery: carried.promptDelivery(),
      setupReceipt: EXISTING_WORKTREE_SETUP,
      launchReceipt: createWorkerLaunchReceipt({ agent: 'opencode' }),
      mode: TERMINAL_MODE,
      timeoutMs: 10_000,
      readinessDeadline: FIXED_TEST_TIME_MS + 10_000,
      effects,
      terminalRevealWarning: undefined,
      onStage: () => undefined
    })

    // Simulate the launched worker running `orca orchestration brief --dispatch <id>`.
    queueMicrotask(() => {
      db.recordDispatchBriefFetched(dispatch.id)
    })

    const settled = await settlePromise
    expect(sendSpy).not.toHaveBeenCalled()
    // The carried spawn baseline registers an unsupported-observation receipt (the live prompt
    // correlation was retired with the codex-era mechanism), so acceptance is the best receipt:
    // the brief fetch still settles the dispatch without a PTY paste.
    expect(settled).toMatchObject({ state: 'ready', turnStart: 'unsupported' })
    expect(db.getDispatchContextById(dispatch.id)?.brief_fetched_at).toEqual(expect.any(String))
  })

  // "uses brief fetch or real turn-start observation for carried readiness... 10-minute never-ready
  // report" rode the live carried-launch observation: the spawn baseline used to register a real
  // prompt correlation (observeTurnStart/onBriefWon wired only for a supported baseline), and the
  // hook-working and follow-up observation legs rode it. The registration is a static
  // unsupported-observation receipt now, so those observation races have no carrier; the retained
  // carried lane (the brief stamp settles, awaiting-agent hands off, and the 10-minute never-ready
  // report still fires) is covered by the fresh-launch settlement above,
  // placed-worker-readiness.test.ts, and worker-start-background-readiness.test.ts.
  it('builds valid launch plans without altering non-Windows empty-prompt launches', () => {
    const plan = buildAgentStartupPlan({
      agent: 'opencode2',
      prompt: '',
      cmdOverrides: {},
      platform: 'darwin',
      allowEmptyPromptLaunch: true,
      suppressStartupUpdatePrompt: true
    })
    expect(plan).not.toBeNull()
    // Startup update suppression rides the environment now (OPENCODE_DISABLE_AUTOUPDATE); the
    // codex era injected `check_for_update_on_startup=false` into the launch line instead.
    expect(plan?.env?.OPENCODE_DISABLE_AUTOUPDATE).toBe('true')
    expect(plan?.launchCommand).not.toContain('orchestration brief')
  })
})
