// A connector call's result as a bot setup surface reads it: the cloud's code, or why there is none.
import { connectorCloudFailure, type BotCloudResult } from '../../shared/connector-cloud-result'
import type { ConnectorResult } from './connector-cloud-request'

export function botsCloudAnswer<T>(result: ConnectorResult<T>): BotCloudResult<T> {
  return result.ok ? result : connectorCloudFailure(result)
}

/** A bare 404 is a cloud without that source's routes; a 404 with a code is that code. */
export const offAnswer =
  (off: string) =>
  <T>(result: ConnectorResult<T>): BotCloudResult<T> =>
    !result.ok && result.status === 404 && result.error === null
      ? { ok: false, error: off }
      : botsCloudAnswer(result)
