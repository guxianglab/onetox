import type { TuiAgent } from './tui-agent'
import { skipsLinuxOrcaCliRename } from '../../cli/orca-cli-command-name'
import type { TuiAgentConfig, TuiAgentConfigSource } from './tui-agent-config-types'

function resolveTuiAgentConfig(source: TuiAgentConfigSource): TuiAgentConfig {
  return {
    ...source,
    launchCmd: source.launchCmd ?? source.detectCmd,
    expectedProcess: source.expectedProcess ?? source.detectCmd
  }
}

const TUI_AGENT_CONFIG_SOURCE: Record<TuiAgent, TuiAgentConfigSource> = {
  opencode: {
    detectCmd: 'opencode',
    promptInjectionMode: 'flag-prompt',
    // Why: opencode enables bracketed paste before its composer mounts; wait for the post-\x1b[?2004h show-cursor so paste lands.
    draftPasteReadySignal: 'render-cursor-after-bracketed-paste',
    // OpenCode 2 renders input before loading its agent list; only the later agent/model row proves submit readiness.
    submitPasteReadySignal: 'opencode-agent-row',
    // Two Windows ConPTY hosts enabled paste at ~4.8s and composer readiness at ~10s; the 8s default pasted blind. Signals arrived reliably (#22479).
    draftPasteReadyTimeoutMs: 20_000,
    // Why: OpenCode inserts a paste asynchronously and drops an Enter that beats it, leaving `[Pasted ~N lines]` held (#45760).
    // One retry: the paste lands well within the first recheck; a refusal after that is OpenCode's own (no model).
    submitRetryBudgetMs: 1000,
    // Why: OpenCode decodes CSI-u Ctrl+Enter without local ConPTY kitty negotiation (#25372).
    ctrlEnterEncoding: 'csi-u',
    composerReadyCaptures: [
      'opencode-1-18-32-timed-boot-slow',
      'opencode-1-18-32-timed-boot-hidden-pane',
      'opencode-1-18-32-timed-first-launch',
      'opencode-cmd-2-0-21-timed-warm-server'
    ]
  },
  opencode2: {
    detectCmd: 'opencode2',
    // The private server inherits this pane's hook endpoint and identity.
    launchCmd: 'opencode2 --standalone',
    promptInjectionMode: 'flag-prompt',
    draftPasteReadySignal: 'render-cursor-after-bracketed-paste',
    submitPasteReadySignal: 'opencode-agent-row',
    draftPasteReadyTimeoutMs: 20_000,
    submitRetryBudgetMs: 1000,
    composerReadyCaptures: [
      'opencode-2-0-18-timed-boot-hidden-pane',
      'opencode-2-0-21-timed-cold-standalone',
      'opencode-2-0-21-timed-cold-standalone-hidden-pane',
      'opencode-2-0-21-timed-natural-load-enter-dropped',
      'opencode-2-0-14-timed-cold-standalone'
    ]
  },
  dsh: {
    detectCmd: 'dsh-tui',
    detectCmdAliases: ['dst'],
    detectRequiredCommands: ['dsh'],
    // A first bare launch opens the session browser instead of the composer.
    launchCmd: 'dsh-tui .',
    expectedProcess: 'dsh',
    promptInjectionMode: 'stdin-after-start',
    // The whale intro keeps repainting behind the ready composer.
    draftPasteReadySignal: 'dsh-composer-prompt',
    // Why: dsh-tui's launchpad (0.17) and chat composer (0.20) refuse Enter, keeping the draft,
    // until its session is ready (1-24 s).
    submitRetryDelayMs: 1000,
    submitRetryBudgetMs: 30_000
  }
}

export const TUI_AGENT_CONFIG: Record<TuiAgent, TuiAgentConfig> = Object.fromEntries(
  Object.entries(TUI_AGENT_CONFIG_SOURCE).map(([agent, source]) => [
    agent,
    resolveTuiAgentConfig(source)
  ])
) as Record<TuiAgent, TuiAgentConfig>

export function isTuiAgent(value: unknown): value is TuiAgent {
  return typeof value === 'string' && Object.hasOwn(TUI_AGENT_CONFIG, value)
}

export function agentSuppressesOscColorQueryReplies(agent: unknown): boolean {
  return isTuiAgent(agent) && TUI_AGENT_CONFIG[agent].suppressOscColorQueryReplies === true
}

export function getTuiAgentDetectCommands(config: TuiAgentConfig): string[] {
  return [config.detectCmd, ...(config.detectCmdAliases ?? [])]
}

export function getTuiAgentLaunchCommand(
  config: TuiAgentConfig,
  platform: NodeJS.Platform,
  opts?: { isRemote?: boolean }
): string {
  if (platform === 'linux' && skipsLinuxOrcaCliRename(opts?.isRemote)) {
    return config.launchCmd
  }
  return config.launchCmdByPlatform?.[platform] ?? config.launchCmd
}
