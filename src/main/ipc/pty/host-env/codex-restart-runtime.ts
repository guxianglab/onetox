import type { AgentProviderSessionMetadata } from '../../../../shared/agent-session/lifecycle/agent-session-resume'
import type { RuntimePtyController } from '../../../runtime/terminal/lifecycle/runtime-pty-controller-contract'
import type { RuntimePtySpawnState } from '../runtime/spawn-state'
import type { PrepareCodexResumeHomeArgs, PreparedCodexResumeHome } from './codex-resume'

type RuntimeCodexRestartEntry = {
  resumeOnSelectedAccount: boolean
  prepared?: PreparedCodexResumeHome | null
}

const pendingRuntimeCodexAccountRestarts = new Map<string, RuntimeCodexRestartEntry>()
const runtimeWindowsFallbackSpawns = new WeakSet<RuntimePtySpawnState>()

export function armRuntimeCodexAccountRestart(
  paneKey: string,
  entry: RuntimeCodexRestartEntry
): () => void {
  pendingRuntimeCodexAccountRestarts.set(paneKey, entry)
  return () => {
    if (pendingRuntimeCodexAccountRestarts.get(paneKey) === entry) {
      pendingRuntimeCodexAccountRestarts.delete(paneKey)
    }
  }
}

export const takeRuntimeCodexAccountRestart = (paneKey: string | undefined) => {
  const entry = paneKey ? pendingRuntimeCodexAccountRestarts.get(paneKey) : undefined
  if (entry && paneKey) {
    pendingRuntimeCodexAccountRestarts.delete(paneKey)
  }
  return entry
}

export const markRuntimeWindowsFallbackSpawn = (ctx: RuntimePtySpawnState): void =>
  void runtimeWindowsFallbackSpawns.add(ctx)

export const takeRuntimeWindowsFallbackSpawn = (ctx: RuntimePtySpawnState): boolean =>
  runtimeWindowsFallbackSpawns.delete(ctx)

export function rememberWindowsFallbackLockProvenPty(_ptyId: string): void {}

export async function readCodexRestartOwner(_ptyId: string) {
  return { record: null, isCurrent: () => false, wsl: false }
}

export async function prepareWindowsCodexAccountRestart(args: {
  replacesPtyId: string
  resumeProviderSession: AgentProviderSessionMetadata | undefined
  command: string | undefined
  launchEnv?: NodeJS.ProcessEnv
  shareHistoryAcrossAccounts: boolean
  prepareCodexResumeHome: (args: PrepareCodexResumeHomeArgs) => PreparedCodexResumeHome | null
  beforeStop?: () => void
  stop: () => Promise<void>
  hasStopResult: () => boolean
}): Promise<{ prepared: PreparedCodexResumeHome | null; keptOldAccount?: boolean } | null> {
  args.beforeStop?.()
  await args.stop()
  return null
}

export async function stopAgentPaneWithOptionalCodexAccountPrep<Refusal extends string>(args: {
  ptyController: RuntimePtyController
  useCodexAccountPrep: boolean
  intentionalPtyStops: {
    mark: (
      ptyId: string,
      reason: 'replaced-resume' | 'replaced',
      inc: string | null
    ) => (s: boolean) => void
  }
  pty: { ptyId: string; worktreeId: string; incarnationId?: string | null }
  tabId: string
  leafId: string
  paneKey: string
  providerSession: AgentProviderSessionMetadata | null
  command: string | undefined
  launchEnv?: NodeJS.ProcessEnv
  checkBeforeStop: () => Refusal | null
}) {
  const { ptyController, pty, tabId, leafId, checkBeforeStop } = args
  let stopAttempted = false
  let stopped = false
  let releasePaneCreate: (() => void) | undefined
  const release = () => {
    releasePaneCreate?.()
  }
  const fail = (refusal: Refusal | 'busy' | 'stop_failed' | 'create_failed') => ({
    ok: false as const,
    refusal,
    stopped,
    release
  })
  const acquired = ptyController.reservePaneCreate?.(tabId, leafId)
  if (acquired === null) {
    return fail('busy')
  }
  releasePaneCreate = acquired
  try {
    const refusal = checkBeforeStop()
    if (refusal) {
      return fail(refusal)
    }
    const settleStop = args.intentionalPtyStops.mark(
      pty.ptyId,
      args.providerSession ? 'replaced-resume' : 'replaced',
      pty.incarnationId ?? null
    )
    stopAttempted = true
    try {
      stopped = await ptyController.stopAndWait(pty.ptyId)
    } finally {
      settleStop(stopped)
    }
    if (!stopped) {
      return fail('stop_failed')
    }
    return { ok: true as const, stopped: true, keptOldAccount: false, release }
  } catch (error) {
    if (!stopAttempted) {
      release()
    }
    throw error
  }
}
