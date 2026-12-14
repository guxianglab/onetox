import type { AgentType } from '../../shared/agent-status/contracts/agent-status-types'

export type ResolveSessionFileOptions = {
  strictErrors?: boolean
  assertCurrent?: () => void
  claudeProjectsDir?: string
  /** Claude only: probe this cwd's project bucket first in each root. */
  cwd?: string
  /** Defaults to managed Codex then CODEX_HOME/~/.codex, in order. */
  codexSessionsDirs?: string[]
  /** Codex only: a host store's `.jsonl.zst` counts when it holds no plain rollout. */
  includeCompressedCodex?: boolean
  copilotSessionsDir?: string
  grokSessionsDir?: string
  ompSessionsDir?: string
  /** Hook paths are authoritative: Claude filenames may differ from its reported session ID. */
  transcriptPath?: string
  /** Restrict exact-path resolution to this attested guest. */
  wslDistro?: string
}

/** The per-agent transcript file lookup went with its agents; retained agents keep transcripts in
 *  their own stores, so no host session file resolves. */
export async function resolveSessionFilePath(
  _agent: AgentType,
  _sessionId: string,
  _options: ResolveSessionFileOptions = {},
  signal?: AbortSignal
): Promise<string | null> {
  signal?.throwIfAborted()
  return null
}
