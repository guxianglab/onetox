import type { TerminalAgent } from '../identity/terminal-agent'

/** Claude's composer paint was the only modelled interactive TUI marker; it was removed with Claude. */
export function titleCommandLaunchesInteractiveTui(_title: string, _agent: TerminalAgent): boolean {
  return false
}
