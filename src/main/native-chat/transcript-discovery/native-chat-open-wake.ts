import { agentHookServer } from '../../agent-hooks/server/agent-hook-server'
import { nativeChatTranscriptPathOnExecutionHost } from '../transcript-filesystem/ssh-transcript-path'

/** The host transcript path of a chat. */
export function openNativeChatTranscript(
  sessionId: string,
  requestedPath: string | undefined
): { transcriptPath: string | undefined } {
  const statusRows = agentHookServer.getProviderSessionSourceRowsForSessionId(sessionId)
  const transcriptPath = nativeChatTranscriptPathOnExecutionHost(
    statusRows,
    sessionId,
    requestedPath
  )
  return { transcriptPath }
}
