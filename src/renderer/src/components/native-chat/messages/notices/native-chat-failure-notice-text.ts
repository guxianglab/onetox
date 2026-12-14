import type { Translate } from '@/i18n/use-translate'
import type { AgentSessionFailureFact } from '../../../../../../shared/agent-session/failures/agent-session-failure'
import {
  agentCliInstallationFailureWords,
  sayAgentSessionFailureEnglish
} from '../../../../../../shared/agent-session/failures/agent-session-failure-copy'
import { agentSessionFailureSentence } from '../../../../../../shared/agent-session/failures/agent-session-failure-words'
import { structuredAgentSessionHostPlace } from '../../pane/ownership/use-structured-agent-session-host-label'
import { agentSessionGoalControlWords } from '../../session/goals/agent-session-goal-control-words'
import { agentSessionRestartNoteText } from './agent-session-restart-note-text'
import { sayAgentSessionFailureTranslated } from './agent-session-failure-words-text'

const REWORDABLE_FAILURE_KINDS: ReadonlySet<AgentSessionFailureFact['kind']> = new Set([
  'notSignedIn',
  'savedConversationMissing',
  'claudeBackgroundSessionOwned',
  'pluginInputRequired',
  'modelUnavailable',
  'providerUnavailable',
  'providerSafetyStopped',
  'providerResponseFailed',
  'permissionCheckUnavailable',
  'sessionRestoredWithHistory'
])

const FAILURE_SURFACES = ['row', 'rejection'] as const

export function nativeChatFailureNoticeText({
  text,
  failure,
  agentName,
  hostAgentName,
  hostLabel,
  remoteHost,
  t
}: {
  text: string
  failure: AgentSessionFailureFact | undefined
  agentName?: string
  hostAgentName?: string
  hostLabel: string | null
  remoteHost: boolean
  t: Translate
}): string {
  if (failure) {
    // Reword only text fully described by its fact; other host text may carry command advice.
    if (REWORDABLE_FAILURE_KINDS.has(failure.kind)) {
      const factWordsName =
        failure.kind === 'sessionRestoredWithHistory' ? (hostAgentName ?? agentName) : agentName
      const factSurface = FAILURE_SURFACES.find(
        (surface) =>
          text === agentSessionFailureSentence(failure, surface, { agentName: factWordsName })
      )
      if (factSurface) {
        return agentSessionFailureSentence(
          failure,
          factSurface,
          { agentName },
          sayAgentSessionFailureTranslated
        )
      }
    }
    // The host calls itself this computer; a too-old CLI's words name the host as this reader does.
    if (
      failure.kind === 'startFailed' &&
      agentCliInstallationFailureWords(failure.refusal, sayAgentSessionFailureEnglish)
    ) {
      const cliTooOldSurface = FAILURE_SURFACES.find(
        (surface) => text === agentSessionFailureSentence(failure, surface, { agentName })
      )
      if (cliTooOldSurface) {
        return agentSessionFailureSentence(
          failure,
          cliTooOldSurface,
          { agentName, hostName: structuredAgentSessionHostPlace(remoteHost, hostLabel, t) },
          sayAgentSessionFailureTranslated
        )
      }
    }
  }
  return agentSessionRestartNoteText(text, t) ?? agentSessionGoalControlWords(text)
}
