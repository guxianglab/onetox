import {
  findBotGroupRoomOfSession,
  isBotGroupMemberSession,
  type BotGroup
} from '../../../shared/bots/bot-group'
import { botGroupRoomLabel } from './bot-group-room-label'

/** The session fields the room lookup reads. */
type RoomSession = { structuredSession?: { sessionId: string } | null }

/** The group room a session belongs to, if it is a current member's. */
export function botGroupRoomOfRow(
  groups: readonly BotGroup[],
  session: RoomSession
): { group: BotGroup; roomId: string; label: string } | null {
  const sessionId = session.structuredSession?.sessionId
  const found =
    sessionId && isBotGroupMemberSession(sessionId)
      ? findBotGroupRoomOfSession(groups, sessionId)
      : null
  return found
    ? {
        group: found.group,
        roomId: found.threadId ?? found.group.id,
        label: botGroupRoomLabel(found.group, found.threadId)
      }
    : null
}
