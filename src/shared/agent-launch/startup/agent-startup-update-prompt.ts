import type { TuiAgent } from '../catalog/tui-agent'

// Why: Enter on Codex's "Update available" screen picks "Update now", which installs and exits.
export const STARTUP_UPDATE_PROMPT_SUPPRESSION_ARGS: Partial<Record<TuiAgent, readonly string[]>> =
  {}

export const STARTUP_UPDATE_PROMPT_SUPPRESSION_ENV: Partial<
  Record<TuiAgent, Readonly<Record<string, string>>>
> = {
  opencode: { OPENCODE_DISABLE_AUTOUPDATE: 'true' },
  opencode2: { OPENCODE_DISABLE_AUTOUPDATE: 'true' }
}

/** What keeps an agent's update screen from taking the first Enter OneTox sends. */
export function startupUpdatePromptSuppression(agent: TuiAgent): {
  args: readonly string[]
  env?: Readonly<Record<string, string>>
} {
  return {
    args: STARTUP_UPDATE_PROMPT_SUPPRESSION_ARGS[agent] ?? [],
    env: STARTUP_UPDATE_PROMPT_SUPPRESSION_ENV[agent]
  }
}
