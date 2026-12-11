import { createReadStream } from 'node:fs'
import { join } from 'node:path'
import {
  agentSessionRefusalError,
  isAgentSessionRefusalError
} from '../../../../shared/agent-session/failures/agent-session-wire-refusals'
import type { AgentType } from '../../../../shared/agent-status/contracts/agent-status-types'
import { readNodeFileWithinLimit } from '../../../../shared/file-content/node-bounded-file-reader'
import { extractString } from '../../../../shared/text/trimmed-string'
import { readOpenCodeTranscriptSignalViaWorker } from '../../../ai-vault/scanners/opencode/reader-transport/session-scanner-opencode-sqlite-worker-spawn'
import { admitTranscriptPath } from '../../transcript-discovery/transcript-path-admission'
import { adoptedSourceFolder } from './adopted-source-folder'
import { resolveNativeChatTranscriptAgent } from '../../../../shared/native-chat/native-chat-agent-support'
import { decodeTranscriptStream } from '../../transcript-streaming/transcript-stream-lines'
import {
  isZstdTranscriptPath,
  zstdTranscriptStream
} from '../../transcript-streaming/transcript-zstd-decompression'

export type AdoptedTranscriptSource = {
  providerSessionId: string
  workspaceCwd: string
  /** Host-selected account store, never supplied by a wire caller or persisted. */
  conversationStore?: string
}

type AdoptedSourceIdentity = { sessionId: string | null; cwd: string | null }

export async function assertAdoptedSourceIdentity(
  source: AdoptedTranscriptSource,
  actual: AdoptedSourceIdentity,
  requireCwd = true,
  signal?: AbortSignal,
  agent?: AgentType
): Promise<void> {
  if (actual.sessionId !== source.providerSessionId) {
    throw new Error('The saved conversation does not match the requested provider identity.')
  }
  if (!requireCwd) {
    return
  }
  if (!actual.cwd) {
    throw new Error('This conversation belongs to another directory.')
  }
  // Create resolves a sub-folder conversation's source to that folder, so the import matches exactly.
  if (
    (await adoptedSourceFolder(source.workspaceCwd, actual.cwd, signal, agent)) !==
    source.workspaceCwd
  ) {
    throw otherFolderRefusal()
  }
}

function otherFolderRefusal() {
  return agentSessionRefusalError(
    'agent_session_identity_required',
    { reason: 'transcriptUnreadable', otherFolder: true },
    'This conversation belongs to another directory.'
  )
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null
}

function parseJsonObject(line: string): Record<string, unknown> | null {
  if (!line.trim()) {
    return null
  }
  try {
    return asRecord(JSON.parse(line))
  } catch {
    return null
  }
}

// Observe metadata from the same lines imported into the journal.
export function adoptedTranscriptSourceObserver(input: {
  agent: AgentType
  filePath: string
  source: AdoptedTranscriptSource
  maxSourceBytes: number
  signal?: AbortSignal
}) {
  let sessionId: string | null = null
  let cwd: string | null = null
  /** The conversation's recorded identity, read after every line is observed. */
  const identity = async (): Promise<AdoptedSourceIdentity> => {
    // Moved or copied chats keep their old cwd.
    return { sessionId, cwd }
  }
  function observeRecord(record: Record<string, unknown> | null): boolean {
    if (!record) {
      return cwd !== null
    }
    if (record.type === 'session') {
      sessionId = extractString(record.id)
      cwd = extractString(record.cwd)
    }
    return cwd !== null
  }

  return {
    /** True once the line stream has given the conversation's folder. */
    observe(line: string): boolean {
      return observeRecord(parseJsonObject(line))
    },
    identity,
    async validate() {
      await assertAdoptedSourceIdentity(
        input.source,
        await identity(),
        true,
        input.signal,
        input.agent
      )
    }
  }
}

async function readAdoptedOpenCodeIdentity(
  dbPath: string,
  source: AdoptedTranscriptSource,
  signal?: AbortSignal
): Promise<AdoptedSourceIdentity> {
  const metadata = await readOpenCodeTranscriptSignalViaWorker(
    { dbPath, sessionId: source.providerSessionId },
    signal
  )
  return { sessionId: metadata ? source.providerSessionId : null, cwd: metadata?.cwd ?? null }
}

export async function validateAdoptedOpenCodeSource(
  dbPath: string,
  source: AdoptedTranscriptSource,
  signal?: AbortSignal
): Promise<void> {
  await assertAdoptedSourceIdentity(
    source,
    await readAdoptedOpenCodeIdentity(dbPath, source, signal),
    true,
    signal
  )
}

// Agents record their folder in the opening records, so reading stops there; one record may hold
// a pasted image, so the bound matches the import's record limit.
const ADOPTED_FOLDER_HEAD_BYTES = 16 * 1024 * 1024

function folderCheckedTranscriptAgent(agent: AgentType) {
  // DSH loads a session only in the folder it was saved in.
  if (agent === 'dsh') {
    return agent
  }
  return resolveNativeChatTranscriptAgent(agent)
}

/** Whether create refuses a conversation saved in another folder. */
export function adoptionChecksFolder(agent: AgentType): boolean {
  return folderCheckedTranscriptAgent(agent) !== null
}

/** The folder an adopted conversation resumes in: the workspace, or the sub-folder it was saved in.
 *  Read from the transcript's opening records only; refuses another folder and leaves any other
 *  outcome, including which conversation the file holds, to the full import. */
type AdoptedTranscriptFolderInput = {
  agent: AgentType
  filePath: string
  source: AdoptedTranscriptSource
  signal?: AbortSignal
}

export async function resolveAdoptedTranscriptFolder(
  input: AdoptedTranscriptFolderInput
): Promise<string> {
  const { source } = input
  const transcriptAgent = folderCheckedTranscriptAgent(input.agent)
  try {
    let actual: { cwd: string | null } | null = null
    if (transcriptAgent === 'opencode') {
      actual = await readAdoptedOpenCodeIdentity(input.filePath, source, input.signal)
    } else if (transcriptAgent) {
      actual = await readAdoptedTranscriptHeadIdentity(input)
    }
    if (!actual?.cwd) {
      return source.workspaceCwd
    }
    const folder = await adoptedSourceFolder(
      source.workspaceCwd,
      actual.cwd,
      input.signal,
      input.agent
    )
    if (folder === null) {
      throw otherFolderRefusal()
    }
    return folder ?? source.workspaceCwd
  } catch (error) {
    const refusal = isAgentSessionRefusalError(error) ? error.refusal : null
    if (refusal?.code === 'agent_session_identity_required' && refusal.details?.otherFolder) {
      throw error
    }
    return source.workspaceCwd
  }
}

async function readAdoptedTranscriptHeadIdentity(input: AdoptedTranscriptFolderInput) {
  const observer = adoptedTranscriptSourceObserver({
    ...input,
    maxSourceBytes: 1024 * 1024
  })
  const found = new AbortController()
  try {
    const raw = createReadStream(input.filePath, {
      end: ADOPTED_FOLDER_HEAD_BYTES - 1,
      signal: input.signal ? AbortSignal.any([input.signal, found.signal]) : found.signal
    })
    await decodeTranscriptStream(
      isZstdTranscriptPath(input.filePath) ? zstdTranscriptStream(raw) : raw,
      input.filePath,
      0,
      (line) => {
        if (observer.observe(line)) {
          found.abort()
        }
        return null
      },
      false
    )
  } catch (error) {
    if (!found.signal.aborted || input.signal?.aborted) {
      throw error
    }
  }
  return observer.identity()
}
