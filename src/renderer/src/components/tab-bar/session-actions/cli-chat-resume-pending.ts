import { useSyncExternalStore } from 'react'
import { isCliChatResumePaneSettling, type CliChatResumeSource } from './cli-chat-resume-source'
import { CLI_CONVERSATION_ADOPTING_AGENTS } from '../../../../../shared/agent-session/view/structured-agent-cli-conversation-adoption'

const pending = new Map<string, { controller: AbortController; source: CliChatResumeSource }>()
const listeners = new Set<() => void>()
const changed = () => listeners.forEach((listener) => listener())
const keyFor = (source: CliChatResumeSource) =>
  [
    source.executionHostId,
    CLI_CONVERSATION_ADOPTING_AGENTS[source.agent],
    source.providerSessionId
  ].join('\0')
const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function useCliChatResumePending(source: CliChatResumeSource | null): boolean {
  return useSyncExternalStore(
    subscribe,
    () => !!source && (pending.has(keyFor(source)) || isCliChatResumePaneSettling(source)),
    () => false
  )
}

export { pending, changed, keyFor }
