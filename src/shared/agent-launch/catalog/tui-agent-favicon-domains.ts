import type { TuiAgent } from './tui-agent'

/** Google favicon-service domains for agents both apps draw from a favicon. */
export const TUI_AGENT_FAVICON_DOMAINS: Partial<Record<TuiAgent, string>> = {
  antigravity: 'antigravity.google'
}
