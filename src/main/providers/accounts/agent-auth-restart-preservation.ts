import type { Store } from '../../persistence/loading-store/store'

/** Codex auth sync is gone with Codex; the type stays for callers that still pass a null slot. */
export type CodexRuntimeAuthSync = Record<string, never>
type ShutdownStore = Pick<Store, 'flushPendingOrThrowAsync'>

export type AgentAuthRestartPreservationOptions = {
  codexRuntimeHome?: CodexRuntimeAuthSync | null
  store?: ShutdownStore | null
}

export async function preserveAgentAuthBeforeRestart({
  store
}: AgentAuthRestartPreservationOptions): Promise<void> {
  await store?.flushPendingOrThrowAsync({ drainToStableGeneration: false })
}
