import { defineFixture } from '../../../../component-fixtures/component-fixture'
import { NativeChatComposerNotices } from './NativeChatComposerNotices'
import { structuredSessionNotices } from '../../messages/notices/native-chat-structured-session-notices'
import { structuredAgentSessionReadFailureNotice } from '../../messages/notices/structured-agent-session-read-failure-notice'

// Captured retained-opening read refusal: history is absent while creation still owns Retry.
const refusal = {
  code: 'agent_session_identity_required',
  details: { reason: 'recordMissing' }
} as const

export const openingRetry = defineFixture({
  width: 720,
  render: () => (
    <div className="native-chat-appearance p-4">
      <NativeChatComposerNotices
        notices={structuredSessionNotices({
          launch: { lifecycle: 'visibility-unknown', failure: null, retry: () => {} },
          agentLabel: 'OpenCode 2',
          sessionError: structuredAgentSessionReadFailureNotice(refusal).text,
          readRefusal: refusal,
          composerError: null
        })}
      />
    </div>
  )
})

export const opencodeSignIn = defineFixture({
  width: 720,
  render: () => (
    <div className="native-chat-appearance p-4">
      <NativeChatComposerNotices
        notices={structuredSessionNotices({
          launch: {
            lifecycle: 'failed',
            failure: {
              kind: 'refused',
              code: 'agent_session_operation_invalid',
              details: { reason: 'notSignedIn' }
            },
            retry: () => {}
          },
          agentLabel: 'OpenCode',
          sessionError: null,
          composerError: null,
          setup: { signIn: { signingIn: false, signIn: () => {} }, install: null }
        })}
      />
    </div>
  )
})

function cliInstall(agentLabel: string, phase: 'install' | 'recheck' = 'install') {
  return defineFixture({
    width: 720,
    render: () => (
      <div className="native-chat-appearance p-4">
        <NativeChatComposerNotices
          notices={structuredSessionNotices({
            launch: {
              lifecycle: 'failed',
              failure: {
                kind: 'refused',
                code: 'agent_session_operation_invalid',
                details: { reason: 'cliMissing' }
              },
              retry: () => {}
            },
            agentLabel,
            sessionError: null,
            composerError: null,
            setup: { signIn: null, install: { phase, busy: false, run: () => {} } }
          })}
        />
      </div>
    )
  })
}

export const opencode2Install = cliInstall('OpenCode 2')

export const conversationInOtherFolder = defineFixture({
  width: 720,
  render: () => (
    <div className="native-chat-appearance p-4">
      <NativeChatComposerNotices
        notices={structuredSessionNotices({
          launch: {
            lifecycle: 'failed',
            failure: {
              kind: 'refused',
              code: 'agent_session_identity_required',
              details: { reason: 'transcriptUnreadable', otherFolder: true }
            },
            retry: () => {}
          },
          agentLabel: 'OpenCode',
          sessionError: null,
          composerError: null
        })}
      />
    </div>
  )
})

const TOO_OLD = {
  opencode2: { label: 'OpenCode 2', installedVersion: '0.130.0', minimumVersion: '0.136.0' }
} as const

function cliTooOld(
  phase: 'idle' | 'running' | 'failed',
  hostName = 'this computer',
  agent: keyof typeof TOO_OLD = 'opencode2'
) {
  const { label, installedVersion, minimumVersion } = TOO_OLD[agent]
  return defineFixture({
    width: 720,
    render: () => (
      <div className="native-chat-appearance p-4">
        <NativeChatComposerNotices
          notices={structuredSessionNotices({
            launch: {
              lifecycle: 'failed',
              failure: {
                kind: 'refused',
                code: 'agent_session_operation_invalid',
                details: { agentInstallation: { agent, installedVersion, minimumVersion } }
              },
              retry: () => {}
            },
            agentLabel: label,
            hostName,
            sessionError: null,
            composerError: null,
            setup: {
              signIn: null,
              install: null,
              update: {
                update: null,
                run:
                  phase === 'running'
                    ? { phase }
                    : phase === 'failed'
                      ? { phase, output: 'npm error code EACCES', finishedAt: 0 }
                      : null,
                start: async () => false,
                openFailure: () => {}
              }
            }
          })}
        />
      </div>
    )
  })
}

export const opencode2TooOldUpdate = cliTooOld('idle')
export const opencode2TooOldUpdating = cliTooOld('running')
export const opencode2TooOldUpdateFailed = cliTooOld('failed')
export const opencode2TooOldOnServer = cliTooOld('idle', 'Build server')
