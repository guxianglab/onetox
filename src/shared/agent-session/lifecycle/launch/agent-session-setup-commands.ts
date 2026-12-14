import { TUI_AGENT_DISPLAY_NAMES } from '../../../agent-launch/catalog/tui-agent-display-names'
import type { AgentSessionAccountKind } from '../../failures/agent-session-availability'
import type { AgentStartupShell } from '../../../agent-launch/startup/tui-agent-startup-shell'
import {
  isStockSignInProgramOnly,
  renderSignInArgv,
  resolveSignInOverrideHead
} from './agent-session-sign-in-override'

/** How a chat host installs and signs in each agent. `installCommand` is a POSIX shell line; `windowsInstallScript` is the official PowerShell installer. */
export const AGENT_SESSION_SETUP_COMMANDS = [
  {
    agent: 'opencode',
    loginCommand: ['opencode', 'auth', 'login'],
    installCommand: 'curl -fsSL https://opencode.ai/install | bash'
  },
  { agent: 'opencode2', loginCommand: ['opencode2', 'auth', 'login'] },
  // `dsh web` opens the local Models & credentials UI; users can also set DEEPSEEK_API_KEY.
  {
    agent: 'dsh',
    loginCommand: ['dsh', 'web'],
    installCommand: 'npm install -g @deepseek-ai/dsh'
  }
] as const

export function agentSessionSetupFor(agent: string | undefined) {
  return AGENT_SESSION_SETUP_COMMANDS.find(
    (entry) => entry.agent === agent || TUI_AGENT_DISPLAY_NAMES[entry.agent] === agent
  )
}

/** The terminal command that signs `agent` in on its chat host; `remote` when the user watches from another device.
 *  `commandOverride` is the agent's Command setting, parsed as chat parses it on `platform`; `shell: null` is an unknown Windows shell. */
export function agentSessionSignInCommand(
  agent: string | undefined,
  options: {
    account?: AgentSessionAccountKind
    remote: boolean
    shell?: AgentStartupShell | null
    commandOverride?: string
    platform?: NodeJS.Platform
  }
): string | null {
  const entry = agentSessionSetupFor(agent)
  // Why: host terminals follow the selected managed Claude account; other managed logins aren't known to land.
  if (!entry || options.account === 'managed') {
    return null
  }
  const head = resolveSignInOverrideHead(options)
  const argv = signInStockArgv(entry, options)
  if (argv.length === 0) {
    return null
  }
  const effectiveHead = isStockSignInProgramOnly(head, argv[0], options.shell) ? null : head
  return effectiveHead
    ? renderSignInArgv([...effectiveHead, ...argv.slice(1)], options.shell, 'line')
    : renderSignInArgv(argv, options.shell)
}

/** Human-readable command label for the sign-in hint, omitting shell-dispatch wrappers. */
export function agentSessionSignInDisplayCommand(
  agent: string | undefined,
  options: {
    account?: AgentSessionAccountKind
    remote: boolean
    shell?: AgentStartupShell | null
    commandOverride?: string
    platform?: NodeJS.Platform
  }
): string | null {
  const entry = agentSessionSetupFor(agent)
  if (!entry || options.account === 'managed') {
    return null
  }
  const argv = signInStockArgv(entry, options)
  if (argv.length === 0) {
    return null
  }
  const head = resolveSignInOverrideHead(options)
  const effectiveHead = isStockSignInProgramOnly(head, argv[0], options.shell) ? null : head
  return effectiveHead ? [...effectiveHead, ...argv.slice(1)].join(' ') : argv.join(' ')
}

function signInStockArgv(
  entry: (typeof AGENT_SESSION_SETUP_COMMANDS)[number],
  _options: { account?: AgentSessionAccountKind; remote: boolean }
): readonly string[] {
  return entry.loginCommand
}

/** `agentSession.signInEnv`: the account home the chat's launch pins, for its sign-in terminal. */
export type AgentSessionSignInEnv = { env: Record<string, string> }

/** What the sign-in terminal adds to its environment, e.g. so a self-updating CLI doesn't update. */
export function agentSessionSignInEnv(
  agent: string | undefined
): Record<string, string> | undefined {
  const entry = agentSessionSetupFor(agent)
  const loginEnv = entry && 'loginEnv' in entry ? entry.loginEnv : undefined
  return loginEnv ? { ...loginEnv } : undefined
}

/** The shell line that installs `agent` on a host of `hostPlatform`; null when unknown or without one. */
export function agentSessionInstallCommand(
  agent: string | undefined,
  hostPlatform: string | null | undefined
): string | null {
  const entry = agentSessionSetupFor(agent)
  if (!hostPlatform || !entry) {
    return null
  }
  if (hostPlatform === 'win32') {
    // Why powershell.exe: one line that runs the same from PowerShell, cmd and Git Bash terminals.
    return 'windowsInstallScript' in entry
      ? `powershell.exe -NoProfile -ExecutionPolicy Bypass -Command "irm ${String(entry.windowsInstallScript)} | iex"`
      : null
  }
  return 'installCommand' in entry ? entry.installCommand : null
}
