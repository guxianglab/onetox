import { isMCodeTerminalTitle } from '../../../../../shared/agent-status/title/providers/mcode-terminal-title'
import { detectAgentStatusFromTitle } from '../../../../../shared/agent-status/title/agent-title-status'
import {
  AGY_AGENT_NAME_RE,
  DROID_AGENT_NAME_RE,
  HERMES_AGENT_NAME_RE,
  titleHasAnyLegacyAgentName
} from '../../../../../shared/agent-status/title/agent-name-token-match'

export function titleHasExplicitAgentIdentity(title: string): boolean {
  if (!title) {
    return false
  }
  if (
    title.startsWith('. ') ||
    title.startsWith('* ') ||
    title.startsWith('\u2733') ||
    isMCodeTerminalTitle(title)
  ) {
    return true
  }
  return (
    titleHasAnyLegacyAgentName(title) ||
    AGY_AGENT_NAME_RE.test(title) ||
    DROID_AGENT_NAME_RE.test(title) ||
    HERMES_AGENT_NAME_RE.test(title)
  )
}

export function titleIsInconclusiveNativeDroidTitle(title: string): boolean {
  return /\bDroid\b/i.test(title) && detectAgentStatusFromTitle(title) === null
}
