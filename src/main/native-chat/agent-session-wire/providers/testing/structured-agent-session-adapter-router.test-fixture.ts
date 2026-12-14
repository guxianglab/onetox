import type { StructuredAgentSessionAdapter } from '../structured-agent-session-adapter'
import type { StructuredAgentDefinition } from '../structured-agent-definition'
import { StructuredAgentRegistry } from '../structured-agent-registry'

// oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the registry reads only the optional methods a declaration needs; this double has none, so its agents declare none.
const NO_METHODS = {} as StructuredAgentSessionAdapter

function declaringNothing(definition: StructuredAgentDefinition): StructuredAgentDefinition {
  return {
    ...definition,
    capabilities: {
      rewind: false,
      compact: false,
      threadGoal: false,
      contextUsage: false,
      imagePrompts: false,
      steering: definition.capabilities.steering,
      approvalEnforcement: definition.capabilities.approvalEnforcement
    },
    restingOptions: {
      acceptsKey: () => false,
      fallbackModels: () => null,
      effortDefaultsToModel: false
    }
  }
}

export function structuredAgentsDeclaringNothing(
  definitions: readonly StructuredAgentDefinition[]
): StructuredAgentRegistry {
  return new StructuredAgentRegistry(
    definitions.map((definition) => ({
      definition: declaringNothing(definition),
      adapter: NO_METHODS
    }))
  )
}

/** Real retained-agent declarations (option keys accepted) behind a no-behavior adapter double, like the pre-trim claudeAndCodexDeclared rig registry. */
export function retainedAgentsDeclared(
  definitions: readonly StructuredAgentDefinition[]
): StructuredAgentRegistry {
  const unused = (): never => {
    throw new Error('a rig registry never calls its adapters')
  }
  const adapter: StructuredAgentSessionAdapter = {
    ...NO_METHODS,
    compact: unused,
    changeThreadGoal: unused,
    prepareRewind: async (input) => ({
      ok: true,
      revert: { threadId: 'thread', beforeTurnId: input.beforeTurnId, keptTurnId: null }
    }),
    rewind: unused,
    recoverRewind: unused,
    copyConversation: unused
  }
  return new StructuredAgentRegistry(
    definitions.map((definition) => ({
      definition,
      adapter
    }))
  )
}
