// Use session launch resolvers, including missing-program env refresh, for probes so catalogs match the binary/account sessions actually use.

import { createAcpModelCatalogProbe } from '../../../acp/discovery/acp-model-catalog-probe'
import { acpListingNeedsChatFolder } from '../../../acp/discovery/acp-model-discovery-policy'
import type { AcpLaunchSpec } from '../../../acp/launch/acp-launch-contract'
import type { AgentModelCatalogDiscovery } from '../../../native-chat/agent-model-catalog/agent-model-catalog-discovery'
import type { StructuredAgentModelCatalogContext } from '../installation/structured-agent-runtime-registration-types'

export function acpModelCatalogDiscovery(
  spec: AcpLaunchSpec,
  { deps, environment }: StructuredAgentModelCatalogContext
): AgentModelCatalogDiscovery {
  // The probe lists through whichever install, OneTox's or the host's, the account launches.
  const listings = [
    spec,
    ...(spec.hostBackend ? [spec.hostBackend.spec, ...(spec.hostBackend.otherSpecs ?? [])] : [])
  ]
    .map(({ modelDiscovery }) => modelDiscovery)
    .filter((discovery) => discovery.kind !== 'unavailable')
  if (listings.length === 0 && spec.modelDiscovery.kind === 'unavailable') {
    return { kind: 'unavailable', reason: spec.modelDiscovery.reason }
  }
  return {
    kind: 'probe',
    listingNamesConfiguredModel: listings.some((listing) => listing.listingNamesConfiguredModel),
    ...(listings.some(acpListingNeedsChatFolder) ? { listsInChatFolder: true as const } : {}),
    ...(listings.some((listing) => listing.kind === 'session' && listing.listsOnDemand)
      ? { listsOnDemand: true as const }
      : {}),
    probe: createAcpModelCatalogProbe(spec, {
      resolveEnvironment: environment.resolveBaseEnvironment,
      resolveSavedEnvironment: () => environment.resolveBaseEnvironment(true),
      refreshEnvironmentAfterMiss: environment.refreshAfterMissingProgram,
      dataDirectory: deps.stateDirectory,
      ...(deps.resolveAgentLaunchEnv ? { resolveLaunchEnv: deps.resolveAgentLaunchEnv } : {}),
      ...(deps.resolveAgentCommandSettings
        ? { resolveCommandSettings: deps.resolveAgentCommandSettings }
        : {})
    })
  }
}
