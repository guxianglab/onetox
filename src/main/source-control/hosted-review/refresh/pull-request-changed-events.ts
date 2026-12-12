import type { RuntimeClientEvent } from '../../../../shared/remote-runtime/session-graph/runtime-client-events'

/** Lifted from the deleted github PR refresh bundle: the client-event shape the runtime
 *  publishes when a checkout's review changes, kept forge-agnostic for hosted-review. */
export type PullRequestChange = Omit<
  Extract<RuntimeClientEvent, { type: 'pullRequestChanged' }>,
  'type'
>
