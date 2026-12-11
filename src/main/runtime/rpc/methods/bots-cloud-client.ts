import type { BotCloudResult } from '../../../../shared/connector-cloud-result'
import {
  withBotsCloudClient,
  type BotsCloudClient
} from '../../../connector-cloud/bots-cloud-client'
import type { RpcContext } from '../core'

/** Runs `run` with this host's cloud client, as the host's own Orca account. */
export function withHostCloudClient<T>(
  context: RpcContext,
  run: (client: BotsCloudClient) => Promise<BotCloudResult<T>>
): Promise<BotCloudResult<T>> {
  context.runtime.bots.assertEnabled()
  return withBotsCloudClient(context.runtime.getConnectorCloud(), run)
}
