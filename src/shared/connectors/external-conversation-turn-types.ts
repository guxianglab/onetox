import type { ConnectorAsker } from '../connector-asker-contract'
import type { ConnectorPrompt } from '../connector-prompt-contract'
import type { ConnectorFailure } from './connector-failure-contract'

export type { ConnectorAsker, ConnectorFailure, ConnectorPrompt }

export type ConnectorActsFor = 'owner' | 'anyone' | (string & {})

export type ConnectorTurnFor = 'owner' | 'someone_else' | 'none'

export const CONNECTOR_TURN_ORIGINS = ['delivery', 'local'] as const
export type ConnectorTurnOrigin = (typeof CONNECTOR_TURN_ORIGINS)[number]

export type ConnectorDeliveryResult =
  | { outcome: 'accepted'; reopened?: true; inTurn?: true; muted?: true }
  | { outcome: 'refused'; reason: string; failure?: ConnectorFailure }
  | { outcome: 'unknown'; reason: string }
  | { outcome: 'expired' | 'unsupported' }
