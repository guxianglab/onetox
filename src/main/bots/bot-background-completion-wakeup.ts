// Agents checked to start a later turn when background work they started finishes after the turn
// ends. None of the retained agents is proven to, so bot copy makes no promise either way.
import type { BotAgent } from '../../shared/bot-types'

const BACKGROUND_COMPLETION_STARTS_TURN: ReadonlySet<BotAgent> = new Set<BotAgent>([])

export function botBackgroundCompletionStartsTurn(agent: BotAgent): boolean {
  return BACKGROUND_COMPLETION_STARTS_TURN.has(agent)
}
