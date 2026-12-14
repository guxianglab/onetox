// Validate scope synchronously before probing a provider or contacting another host.

import {
  EXTERNAL_AUTOMATION_SCOPE_CODES,
  ExternalAutomationScopeError,
  externalAutomationManagerId,
  externalAutomationTargetForOwner,
  isExternalAutomationProvider,
  type ScopedExternalAutomationRequest
} from '../../../shared/automations/external/external-automation-scope'
import { ownerKey } from '../../../shared/automations/ownership/automation-owner-key'
import type {
  ExternalAutomationProvider,
  ExternalAutomationTarget
} from '../../../shared/automations/external/external-automation'
import type { SshTarget } from '../../../shared/remote-runtime/ssh/ssh-types'

/** Include hidden registrations so the guard can reject them before comparing generations. */
export type DesktopSshTargetRegistry = {
  getSshTargets: () => SshTarget[]
}

export type ResolvedExternalAutomationScope = {
  provider: ExternalAutomationProvider
  target: ExternalAutomationTarget
  sshTarget: SshTarget | null
  managerId: string
  ownerKey: string
}

export function resolveExternalAutomationScope(
  request: ScopedExternalAutomationRequest,
  registry: DesktopSshTargetRegistry
): ResolvedExternalAutomationScope {
  void registry
  if (!isExternalAutomationProvider(request.provider)) {
    throw new ExternalAutomationScopeError(EXTERNAL_AUTOMATION_SCOPE_CODES.providerNotAllowed)
  }
  const { owner } = request
  if (owner.authority.kind !== 'desktop') {
    throw new ExternalAutomationScopeError(EXTERNAL_AUTOMATION_SCOPE_CODES.authorityNotSupported)
  }
  // SSH-host managers are gone with SSH hosts; only the desktop itself may own one.
  if (owner.selector.kind !== 'self') {
    throw new ExternalAutomationScopeError(EXTERNAL_AUTOMATION_SCOPE_CODES.authorityNotSupported)
  }
  return {
    provider: request.provider,
    target: externalAutomationTargetForOwner(owner),
    sshTarget: null,
    managerId: externalAutomationManagerId(owner, request.provider),
    ownerKey: ownerKey(owner)
  }
}
