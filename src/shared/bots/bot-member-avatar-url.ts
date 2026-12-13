import { botMemberSource, type BotMember } from '../bot-types'

// Enterprise hard-slim build: no remote avatar fetch for GitHub members (the id →
// avatars.githubusercontent.com URL construction was removed). Members without a stored
// avatarUrl render their local initial-letter avatar.
export function botMemberAvatarUrl(member: BotMember): string | null {
  if (botMemberSource(member) === 'github') {
    return null
  }
  return member.avatarUrl ?? null
}
