import { ACP_LAUNCH_SPECS } from '../../../acp/launch/acp-launch-registry'
import type { AcpLaunchSpec } from '../../../acp/launch/acp-launch-contract'
import { acpStructuredAgentDefinition } from '../../../acp/session/acp-structured-agent-definitions'
import {
  acpHostProgramTakesNewChats,
  resolveAcpLaunchCommandAsync,
  selectAcpHostAccountHome,
  selectAcpHostAccountHomeForCatalog
} from '../../../acp/launch/acp-launch-command'
import { supportsAcpStructuredLocation } from '../../../acp/session/acp-structured-location-support'
import { acpModelCatalogDiscovery } from '../model-catalog/structured-agent-model-catalog-discovery'
import { getProfileUserDataPath } from '../../../orca-profiles/profile-storage-paths'
import {
  isManagedAgentCli,
  managedAgentCli
} from '../../../managed-agent-cli/managed-agent-cli-registry'
import type {
  StructuredAgentChatProgram,
  StructuredAgentRuntimeMetadata
} from './structured-agent-runtime-registration-types'

export type StructuredAgentRuntimeCatalogEntry = {
  kind: 'acp'
  metadata: StructuredAgentRuntimeMetadata
  spec: AcpLaunchSpec
}

// Why the host's data folder: a start runs OneTox's installed release before PATH.
function acpChatProgram(spec: AcpLaunchSpec): StructuredAgentChatProgram {
  const { agent, managedRuntime } = spec
  return {
    resolve: async (shellEnv, commandSettings) => {
      const env = { ...shellEnv, ...spec.env }
      const options = { commandSettings, dataDirectory: getProfileUserDataPath() }
      return { ...(await resolveAcpLaunchCommandAsync(spec, env, options)), env }
    },
    ...(managedRuntime ? { installable: () => managedRuntime.pin() !== null } : {}),
    // Hosts without the user's own install can install OneTox's copy.
    ...(isManagedAgentCli(agent) ? { installable: () => managedAgentCli(agent).available() } : {}),
    ...(spec.hostBackend
      ? {
          hostAlternative: (shellEnv, settings) =>
            acpHostProgramTakesNewChats(spec, shellEnv, getProfileUserDataPath(), settings),
          ...(managedRuntime ? { onlyHostAlternative: () => managedRuntime.pin() === null } : {})
        }
      : {})
  }
}

function acpMetadata(spec: AcpLaunchSpec): StructuredAgentRuntimeMetadata {
  const { minimumVersions, sharedToolProcess } = spec
  return {
    ...(spec.hostBackend?.followsSelectionBeforeFirstTurn
      ? { followsSelectionBeforeFirstTurn: true as const }
      : {}),
    definition: acpStructuredAgentDefinition(spec),
    chatProgram: acpChatProgram(spec),
    ...(sharedToolProcess
      ? {
          chatToolIdentityGap: async (accountHome, agentVersion) =>
            sharedToolProcess.sessionEnvGap({
              env: spec.account.environment(accountHome, {}),
              ...(agentVersion ? { agentVersion } : {})
            })
        }
      : {}),
    supportsLocation: (location) => supportsAcpStructuredLocation(spec, location),
    ...(minimumVersions
      ? {
          launchCheck: {
            resolveLaunch: async (shellEnv, commandSettings) => {
              const env = { ...shellEnv, ...spec.env }
              const invocation = await resolveAcpLaunchCommandAsync(spec, env, {
                commandSettings,
                dataDirectory: null
              })
              return { ...invocation, env }
            },
            minimumVersions,
            ...(spec.versionArgs ? { versionArgs: spec.versionArgs } : {})
          }
        }
      : {}),
    // New chats and their model catalog prefer a compatible host program, which a chat's account
    // home then pins; reads such as OneTox's own sign-in keep the agent's account.
    resolveAccountHome: async (
      { launchEnv, purpose, permissionMode },
      { stateDirectory, hostLaunchEnvironment, hostSettings, launchArgs }
    ) => {
      // A host program without the chat's permission mode never takes it; `own` sets none.
      const host =
        spec.hostBackend &&
        (purpose === 'launch' || purpose === 'catalog') &&
        (permissionMode === undefined ||
          permissionMode === 'own' ||
          spec.hostBackend.spec.permissionModeConfig?.values[permissionMode] !== undefined)
          ? await hostLaunchEnvironment(spec.agent)
              .then((env) =>
                purpose === 'catalog'
                  ? selectAcpHostAccountHomeForCatalog(spec, env, stateDirectory, hostSettings())
                  : // A chat starting is someone using the agent, so its program may be asked.
                    selectAcpHostAccountHome(spec, env, stateDirectory, hostSettings(), {
                      startsProgram: true
                    })
              )
              .catch(() => null)
          : null
      return (
        host ??
        spec.account.resolve({
          launchEnv,
          stateDirectory,
          launchArgs: () => launchArgs(spec.agent)
        })
      )
    },
    modelCatalog: (context) => acpModelCatalogDiscovery(spec, context),
    transcriptImport: spec.transcriptImport,
    sessionHistory: spec.sessionHistory
  }
}

// One roster supplies both metadata readers and the host's synchronous adapter factories.
export const STRUCTURED_AGENT_RUNTIME_CATALOG: readonly StructuredAgentRuntimeCatalogEntry[] =
  ACP_LAUNCH_SPECS.map((spec) => ({
    kind: 'acp' as const,
    metadata: acpMetadata(spec),
    spec
  }))

export const STRUCTURED_AGENT_RUNTIME_METADATA: readonly StructuredAgentRuntimeMetadata[] =
  STRUCTURED_AGENT_RUNTIME_CATALOG.map(({ metadata }) => metadata)

/** The metadata of `agent`, without constructing its adapter or installing the host. */
export function structuredAgentRuntimeMetadata(
  agent: string
): StructuredAgentRuntimeMetadata | null {
  return (
    STRUCTURED_AGENT_RUNTIME_METADATA.find(({ definition }) => definition.agent === agent) ?? null
  )
}

/** The seed options `agent` still registers: a key it stopped offering would refuse the create. */
export function supportedStructuredSeedOptions(
  agent: string,
  options: Readonly<Record<string, string>> | undefined
): Record<string, string> {
  const definition = structuredAgentRuntimeMetadata(agent)?.definition
  return Object.fromEntries(
    Object.entries(options ?? {}).filter(([key]) => definition?.restingOptions.acceptsKey(key))
  )
}
