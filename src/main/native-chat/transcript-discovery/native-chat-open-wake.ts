import { agentHookServer } from '../../agent-hooks/server/agent-hook-server'
import { nativeChatTranscriptPathOnExecutionHost } from '../transcript-filesystem/ssh-transcript-path'

/**
 * The host transcript path of a chat. Opening a chat no longer wakes anything: the WSL distro
 * wake went with WSL hosts, so `waking` is always null.
 */
export function openNativeChatTranscript(
  sessionId: string,
  requestedPath: string | undefined,
  _wake: boolean
): { transcriptPath: string | undefined; waking: Promise<void> | null } {
  const statusRows = agentHookServer.getProviderSessionSourceRowsForSessionId(sessionId)
  const transcriptPath = nativeChatTranscriptPathOnExecutionHost(
    statusRows,
    sessionId,
    requestedPath
  )
  return { transcriptPath, waking: null }
}
