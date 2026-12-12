import { ProviderSession } from '../../../../shared/rpc-contract/terminal/agent-session-params'
import type { PluginHostMethodContext } from './plugin-host-method-bind'
import type { PluginHistorySession } from './plugin-agent-history'

/** A transcript the resume launch accepts, else none. */
export function resumableTranscript(path: string | undefined): string | undefined {
  const transcript = ProviderSession.shape.transcriptPath.safeParse(path)
  return transcript.success ? transcript.data : undefined
}

/**
 * A session no pane runs, readied as Orca's own terminal Resume readies it. The Agent Session
 * vault behind this flow is gone, so no past session is found: the plugin resumes by id.
 */
export async function preparePluginPastSession(
  _ctx: PluginHostMethodContext,
  _match: { agent: string; sessionId: string; workspacePath: string | null }
): Promise<string | undefined> {
  return undefined
}
