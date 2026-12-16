import { worktreeIdsEqual } from '../../worktree/id'

type TerminalOwner = { connectionId?: string | null; worktreeId?: string }
type SessionOwner = TerminalOwner & { providerSession?: { id: string } }

/** Missing session identity cannot prove that a terminal's root was replaced. */
export function sameAgentStatusSessionOwner(
  previous: SessionOwner,
  incoming: SessionOwner
): boolean {
  return (
    sameAgentStatusTerminalOwner(previous, incoming) &&
    (!previous.providerSession?.id ||
      !incoming.providerSession?.id ||
      previous.providerSession.id === incoming.providerSession.id)
  )
}

export function sameAgentStatusTerminalOwner(
  previous: TerminalOwner,
  incoming: TerminalOwner
): boolean {
  if (
    previous.worktreeId &&
    incoming.worktreeId &&
    !worktreeIdsEqual(previous.worktreeId, incoming.worktreeId)
  ) {
    return false
  }
  return previous.connectionId === incoming.connectionId
}
