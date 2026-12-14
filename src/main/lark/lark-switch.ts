// The Feishu/Lark connector's production gate. Upstream builds gate on the signed-in account's
// cloud allowlist flag. Enterprise builds have no cloud session at all (Wave 3 removed them),
// so their production switch is the deployment itself: configured intranet `ONETOX_LARK_*`
// endpoints enable the connector, and without one it stays off and fail-closed instead of ever
// reaching a public Feishu/Lark host. A dev build may still force it on for tests/rigs.
import { ORCA_CLOUD_LARK_CONNECTOR_FLAG } from '../../shared/orca-profiles/orca-cloud-capabilities'
import { getEnterpriseDefaultConfig, isEnterpriseEdition } from '../../shared/enterprise'
import { unshippedTestSwitchOn } from '../../shared/app-lifecycle/unshipped-test-switch'
import {
  isActiveCloudFlagOn,
  onTeamCapabilitiesInvalidated
} from '../orca-profiles/cloud-auth/active-team-capabilities'

const LARK_CONNECTOR_TEST_SWITCH = 'ORCA_TEST_LARK_CONNECTOR'

/** Enterprise enablement: at least one intranet Lark endpoint is configured. Endpoints the
 *  deployment left unset fail closed at the request level (the reserved `.invalid` host), so a
 *  partially configured mirror still never dials a public endpoint. */
function enterpriseIntranetLarkConfigured(): boolean {
  if (!isEnterpriseEdition()) {
    return false
  }
  const lark = getEnterpriseDefaultConfig().lark
  return lark.openApiBaseUrl !== null || lark.accountsBaseUrl !== null
}

export function larkConnectorOn(): boolean {
  return (
    isActiveCloudFlagOn(ORCA_CLOUD_LARK_CONNECTOR_FLAG) ||
    enterpriseIntranetLarkConfigured() ||
    larkConnectorForcedForRigs()
  )
}

export function larkConnectorForcedForRigs(): boolean {
  return unshippedTestSwitchOn(LARK_CONNECTOR_TEST_SWITCH)
}

export function onLarkConnectorSwitched(listener: (on: boolean) => void): () => void {
  let on = larkConnectorOn()
  return onTeamCapabilitiesInvalidated(() => {
    const next = larkConnectorOn()
    if (next !== on) {
      on = next
      listener(on)
    }
  })
}
