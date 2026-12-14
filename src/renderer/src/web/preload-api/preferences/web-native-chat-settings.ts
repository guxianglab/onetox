import type { GlobalSettings } from '../../../../../shared/settings/global-settings-types'
import type { RuntimeStatus } from '../../../../../shared/remote-runtime/session-graph/runtime-session-contracts'
import type { StoredWebRuntimeEnvironment } from '../../pairing/web-runtime-environment'
import { AGENT_SESSION_USAGE_LIMIT_AUTO_CONTINUE_RUNTIME_CAPABILITY } from '../../../../../shared/agent-session/lifecycle/operations/agent-session-create-capabilities'
import { runtimeChatPermissionSetting } from './web-preference-normalization'
import { callEnvironmentEnvelope } from '../../runtime/client/web-runtime-calls'
import { requireActiveEnvironmentOrNull } from '../../runtime/client/web-runtime-session'

/** Consent is scoped to one paired environment: its id together with its pairing revision. */
function consentOwner(environment: StoredWebRuntimeEnvironment | null): string | null {
  return environment
    ? JSON.stringify([environment.id, environment.pairingRevision ?? environment.createdAt])
    : null
}

let consent: { owner: string | null; value: boolean | undefined } | undefined

export function publish(
  environment: StoredWebRuntimeEnvironment,
  settings: Partial<GlobalSettings>
): void {
  const owner = consentOwner(environment)
  if (owner === consentOwner(requireActiveEnvironmentOrNull())) {
    consent = {
      owner,
      value:
        typeof settings.nativeChatAutoContinueAfterUsageLimit === 'boolean'
          ? settings.nativeChatAutoContinueAfterUsageLimit
          : undefined
    }
  }
}

export function project(settings: GlobalSettings): GlobalSettings {
  const environment = requireActiveEnvironmentOrNull()
  return {
    ...settings,
    nativeChatAutoContinueAfterUsageLimit:
      consent?.owner === consentOwner(environment) ? consent?.value : undefined
  }
}

export async function call<T>(
  environment: StoredWebRuntimeEnvironment,
  method: string,
  params?: unknown
): Promise<T> {
  const response = await callEnvironmentEnvelope<T>(
    environment.id,
    method,
    params,
    15_000,
    environment.pairingRevision ?? environment.createdAt
  )
  if (!response.ok) {
    throw Object.assign(new Error(response.error.message), { code: response.error.code })
  }
  return response.result
}

export async function updates(
  settings: Partial<GlobalSettings>,
  environment: StoredWebRuntimeEnvironment
): Promise<Partial<GlobalSettings>> {
  const result = runtimeChatPermissionSetting(settings, false)
  if (typeof settings.nativeChatAutoContinueAfterUsageLimit === 'boolean') {
    const status = await call<RuntimeStatus>(environment, 'status.get')
    if (status.capabilities?.includes(AGENT_SESSION_USAGE_LIMIT_AUTO_CONTINUE_RUNTIME_CAPABILITY)) {
      return {
        ...result,
        nativeChatAutoContinueAfterUsageLimit: settings.nativeChatAutoContinueAfterUsageLimit
      }
    }
  }
  return result
}
