import { registerAcpRelayAgent } from '../../../acp/process/acp-relay-work-markers'
import { AcpAtRestCommandCatalog } from '../../../acp/discovery/acp-at-rest-commands'
import { resolveNativeChatVisualsSkillLocation } from '../../../native-chat/conversation-files/native-chat-visuals-skill-location'
import { journalSqlReads } from '../../../native-chat/agent-session-journal/journal-sql-reads'
import { acpConversationTitleSyncDeps } from '../naming/claude-user-rename'
import { acpListsCommandsAtRest } from '../../../acp/discovery/acp-model-discovery-policy'
import type { AcpLaunchSpec } from '../../../acp/launch/acp-launch-contract'
import { acpStructuredAgentDefinition } from '../../../acp/session/acp-structured-agent-definitions'
import type { SavedProviderTurnReads } from '../../../native-chat/agent-session-journal/journal-provider-turn-saved'
import { createAcpAgentConnection } from '../../../acp/process/acp-agent-connection'
import { createOpenCodeAcpConnection } from '../../../opencode/acp/opencode-acp-connection'
import { acpStructuredLaunchPart } from '../../../acp/launch/acp-structured-launch-resolution'
import { AcpStructuredSessionAdapter } from '../../../acp/session/acp-structured-session-adapter'
import {
  composeStructuredLaunch,
  composeStructuredLaunchRead,
  structuredAgentLaunchSources
} from '../launch/structured-agent-launch-composition'
import {
  STRUCTURED_AGENT_RUNTIME_CATALOG,
  type StructuredAgentRuntimeCatalogEntry
} from './structured-agent-runtime-metadata'
import type {
  StructuredAgentAdapterContext,
  StructuredAgentRuntimeAdapter,
  StructuredAgentRuntimeRegistration
} from './structured-agent-runtime-registration-types'

function savedProviderTurns(context: StructuredAgentAdapterContext): SavedProviderTurnReads {
  const { readers } = context.journalDatabase
  return {
    hasProviderTurn: (sessionId, nativeId, sinceFence) =>
      journalSqlReads(readers, sessionId).hasProviderTurn(nativeId, sinceFence),
    hasRecordedItem: (sessionId, itemId) =>
      journalSqlReads(readers, sessionId).hasRecordedItem(itemId)
  }
}

function createAcpAdapter(
  spec: AcpLaunchSpec
): StructuredAgentRuntimeRegistration['createAdapter'] {
  registerAcpRelayAgent(spec)
  return (context) => {
    const { deps, followUps } = context
    const savedSession = savedProviderTurns(context)
    const definition = acpStructuredAgentDefinition(spec)
    const sources = structuredAgentLaunchSources(context)
    const part = acpStructuredLaunchPart(spec, {
      savedSession,
      ...deps.acpLaunchCommand,
      resolveLaunchArgs: () => deps.resolveLaunchArgs(spec.agent),
      dataDirectory: deps.stateDirectory,
      logger: deps.logger
    })
    return new AcpStructuredSessionAdapter({
      spec,
      textTaskLaunch: {
        resolveEnvironment: sources.resolveBaseEnvironment,
        resolveLaunchEnv: sources.resolveAgentLaunchEnv,
        resolveCommandSettings: sources.resolveCommandSettings,
        refreshEnvironmentAfterMiss: sources.refreshAfterMissingProgram,
        ...deps.acpLaunchCommand,
        dataDirectory: deps.stateDirectory
      },
      // A throwaway session in the chat's folder reports the commands that chat gets.
      ...(acpListsCommandsAtRest(spec.modelDiscovery)
        ? {
            atRestCommands: new AcpAtRestCommandCatalog(spec, {
              ...deps.acpLaunchCommand,
              resolveWorkspacePath: deps.resolveWorkspacePath,
              resolveEnvironment: context.environment.resolveBaseEnvironment,
              refreshEnvironmentAfterMiss: context.environment.refreshAfterMissingProgram,
              resolveLaunchEnv: deps.resolveAgentLaunchEnv,
              resolveCommandSettings: deps.resolveAgentCommandSettings,
              dataDirectory: deps.stateDirectory,
              resolveVisualsSkill: () =>
                deps.nativeChatVisuals && deps.nativeChatVisuals.isEnabled?.() !== false
                  ? resolveNativeChatVisualsSkillLocation()
                  : Promise.resolve(null),
              logger: deps.logger
            })
          }
        : {}),
      resolveLaunch: composeStructuredLaunch(definition, sources, part),
      readLaunch: composeStructuredLaunchRead(definition, sources, part),
      dataDirectory: deps.stateDirectory,
      resolveLaunchArgs: () => deps.resolveLaunchArgs(spec.agent),
      connect:
        deps.openAcpConnection ??
        (spec.agent === 'opencode' || spec.agent === 'opencode2'
          ? createOpenCodeAcpConnection
          : createAcpAgentConnection),
      onChildWorkEvidence: (sessionId, evidence, producer) =>
        context.host()?.publishChildWorkEvidence(sessionId, evidence, producer),
      keptWork: async (sessionId) => {
        const work = await context.host()?.currentWork(sessionId)
        // The oldest unanswered send is the prompt the agent owes; later ones are queued behind it.
        const sends = work?.restatedSubmissions() ?? []
        const send = sends[0]
        const turn = work?.activeTurn()
        const body = turn?.item.body
        const sentAt =
          body?.kind === 'turn' ? (body.requestedAt ?? body.startedAt) : send?.submittedAt
        return {
          turnId: turn?.turnId ?? null,
          unansweredSendId: send?.clientMessageId ?? null,
          unansweredSendIds: sends.map((s) => s.clientMessageId),
          sentAt: sentAt ?? null
        }
      },
      ...(deps.readProcessStartTime ? { readProcessStartTime: deps.readProcessStartTime } : {}),
      onDispatchSettledLate: followUps.onDispatchSettledLate,
      persistResumePoint: async ({ sessionId, fence, handle }) => {
        await context.store.updateRecord(sessionId, {
          kind: 'resume-point',
          args: { fence, handle, now: Date.now() }
        })
      },
      logger: deps.logger,
      ...acpConversationTitleSyncDeps({
        source: spec.agent,
        store: context.store,
        naming: deps.conversationNaming,
        logger: deps.logger
      }),
      onEvent: context.deliverLifecycle
    })
  }
}

function registrationWithAdapter(
  entry: StructuredAgentRuntimeCatalogEntry
): StructuredAgentRuntimeRegistration {
  // Keep overrides visible through both the metadata and full-registration views.
  return Object.assign(entry.metadata, { createAdapter: createAcpAdapter(entry.spec) })
}

export const STRUCTURED_AGENT_RUNTIME_REGISTRATIONS: readonly StructuredAgentRuntimeRegistration[] =
  STRUCTURED_AGENT_RUNTIME_CATALOG.map(registrationWithAdapter)

/** The registration of `agent`; null for an agent this runtime does not drive. */
export function structuredAgentRuntimeRegistration(
  agent: string
): StructuredAgentRuntimeRegistration | null {
  return (
    STRUCTURED_AGENT_RUNTIME_REGISTRATIONS.find(({ definition }) => definition.agent === agent) ??
    null
  )
}
