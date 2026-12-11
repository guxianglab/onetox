// How each agent's own CLI reports its version, where its releases are published, and how it updates.

import type { AgentCliUpdateAgent } from '../../shared/agent-launch/installation/agent-cli-update'
import {
  compareAppVersions,
  type parseCliVersion
} from '../../shared/app-lifecycle/identity/app-version'
import { parseCodexCliVersion } from '../../shared/agent-launch/startup/codex-cli-installation'
import { agentSessionInstallCommand } from '../../shared/agent-session/lifecycle/launch/agent-session-setup-commands'
import type { AgentCliReleaseSource } from './agent-cli-latest-release'

/** Runs `args` on the found CLI, or names a command the user runs themselves; a bare http(s) URL as `command` names a page to open. */
export type AgentCliUpdatePlan =
  | { runnable: true; args: readonly string[] }
  | { runnable: false; command: string }

type AgentCliUpdateDefinition = {
  parseVersion?: typeof parseCliVersion
  /** Its launcher runs a newer copy from elsewhere, so an unchanged file doesn't mean an unchanged version. */
  updatesOutsideLauncher?: true
  latest: (
    installed: string,
    realPath: string,
    env?: Readonly<Record<string, string>>
  ) => AgentCliReleaseSource
  plan: (installed: string, realPath: string) => AgentCliUpdatePlan
}

const npm = (pkg: string): AgentCliReleaseSource => ({ kind: 'npm', package: pkg })
const selfUpdate = (...args: string[]): (() => AgentCliUpdatePlan) => {
  const plan: AgentCliUpdatePlan = { runnable: true, args }
  return () => plan
}

// `codex update` arrived in 0.126.0; older builds are updated by hand.
const CODEX_UPDATE_COMMAND_SINCE = '0.126.0'

// Only the agent's own keg counts: a mise or Volta shim on PATH resolves into that manager's keg.
function homebrewUpgradeCommand(keg: string, realPath: string): string | null {
  const owner = /\/(Caskroom|Cellar)\/([^/]+)\//.exec(realPath.replaceAll('\\', '/'))
  return owner?.[2] === keg
    ? `brew upgrade ${owner[1] === 'Caskroom' ? '--cask ' : ''}${keg}`
    : null
}

// The CLI's own update only prints the package manager's command for an install it owns.
const packageManagerPlan = (command: string | null): AgentCliUpdatePlan | null =>
  command ? { runnable: false, command } : null

// The `claude-code` cask follows Claude's stable channel rather than the one Orca compares
// against, so it keeps `claude update`, which names the brew command or the `@latest` cask.
function claudeUpdatePlan(_installed: string, realPath: string): AgentCliUpdatePlan {
  const command = /Microsoft[/\\]WinGet[/\\]Packages[/\\]Anthropic\.ClaudeCode_/i.test(realPath)
    ? 'winget upgrade Anthropic.ClaudeCode'
    : homebrewUpgradeCommand('claude-code@latest', realPath)
  return packageManagerPlan(command) ?? { runnable: true, args: ['update'] }
}

function manualCodexUpdateCommand(realPath: string): string {
  const path = realPath.replaceAll('\\', '/')
  if (path.includes('/node_modules/@openai/codex/')) {
    return 'npm install -g @openai/codex@latest'
  }
  return (
    homebrewUpgradeCommand('codex', path) ??
    agentSessionInstallCommand('codex', process.platform) ??
    'codex update'
  )
}

export function isNpmInstall(realPath: string): boolean {
  return /[/\\]node_modules[/\\]/.test(realPath)
}

// Other self-updates follow how the CLI was installed (native, npm, bun, Homebrew), and a
// package manager behind the release is caught by the version read after it.
const AGENT_CLI_UPDATE_DEFINITIONS: Record<AgentCliUpdateAgent, AgentCliUpdateDefinition> = {
  claude: {
    // Over an npm install `claude update` installs npm's tag for the channel, which can lag Claude's own release.
    latest: (_installed, realPath) =>
      isNpmInstall(realPath) ? { kind: 'claude-npm' } : { kind: 'claude' },
    plan: claudeUpdatePlan
  },
  codex: {
    parseVersion: parseCodexCliVersion,
    // Codex's npm, Homebrew and standalone builds all publish from this release.
    latest: () => ({ kind: 'github', repo: 'openai/codex', tagPrefix: 'rust-v' }),
    plan: (installed, realPath) =>
      compareAppVersions(installed, CODEX_UPDATE_COMMAND_SINCE) >= 0
        ? { runnable: true, args: ['update'] }
        : { runnable: false, command: manualCodexUpdateCommand(realPath) }
  },
  // `opencode upgrade` stays on the installed major: 1.x ships as opencode-ai, 2.x as @opencode/cli.
  opencode: {
    latest: (installed) =>
      npm(compareAppVersions(installed, '2.0.0') >= 0 ? '@opencode/cli' : 'opencode-ai'),
    plan: selfUpdate('upgrade')
  },
  opencode2: { latest: () => npm('@opencode/cli'), plan: selfUpdate('upgrade') },
  // `agy update` installs the build Google's manifest names, as its own background updater does.
  antigravity: { latest: () => ({ kind: 'agy' }), plan: selfUpdate('update') },
  // Official `dsh` ships via npm or bundled inside the DeepSeek Harness Desktop app.
  dsh: {
    latest: () => npm('@deepseek-ai/dsh'),
    plan: (_installed, realPath) => {
      const normalized = realPath.replaceAll('\\', '/')
      const brew = homebrewUpgradeCommand('deepseek-harness', normalized)
      if (brew) {
        return { runnable: false, command: brew }
      }
      if (/\/DeepSeek Harness(?:\.app\/Contents)?\/Resources\/runtime\/cli\//i.test(normalized)) {
        return { runnable: false, command: 'https://deepseek-harness.github.io/deepseek-harness/' }
      }
      return { runnable: false, command: 'npm install -g @deepseek-ai/dsh@latest' }
    }
  }
}

export function agentCliUpdateDefinition(agent: AgentCliUpdateAgent): AgentCliUpdateDefinition {
  return AGENT_CLI_UPDATE_DEFINITIONS[agent]
}
