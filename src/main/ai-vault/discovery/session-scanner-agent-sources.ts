import { homedir } from 'node:os'
import { basename, join } from 'node:path'
import type { AiVaultAgent } from '../../../shared/ai-vault/contracts/ai-vault-types'
import type { AiVaultFileDeletableAgent } from '../../../shared/ai-vault/contracts/ai-vault-session-deletion'
import {
  codexHomeForSessionsDir,
  uniqueCodexSessionsDirs
} from '../scanners/codex/session-scanner-codex-paths'
import { codexSessionRootRank } from '../scanners/codex/codex-session-root-dedup'
import { DSH_AGENT_SOURCE } from '../scanners/dsh/session-scanner-dsh-source'
import {
  claudeProjectsRootDirs,
  codexHomeSessionsDir,
  wslHomeSessionDirs
} from './session-scanner-roots'
import { isClaudeProjectBucketDirectory } from '../scanners/claude/claude-project-dir-encoding'
import type { AiVaultScanOptions, FileWithMtime } from '../session-scanner-types'
import { ANTIGRAVITY_SESSION_SOURCE } from '../scanners/antigravity/session-scanner-antigravity-sources'

export const DEFAULT_CODEX_HOME_DIR = join(homedir(), '.codex')

/** Shared discovery rules constrain which paths the delete validator accepts. */
export type AiVaultAgentSource = {
  rootDirs: (options: AiVaultScanOptions, wslHomeDirs: readonly string[]) => string[]
  extensions: readonly string[]
  filePredicate?: (filePath: string) => boolean
  selectFiles?: (files: readonly FileWithMtime[]) => FileWithMtime[]
  contentDependencyPath?: (filePath: string) => string | undefined | Promise<string | undefined>
  directoryPredicate?: (name: string, depth: number) => boolean
  mergeRootDiscoveries?: boolean
  dedupeRealRootDirs?: boolean
}

type AiVaultAgentSourceTable = Partial<Record<AiVaultAgent, AiVaultAgentSource>>

export const AI_VAULT_AGENT_SOURCES: AiVaultAgentSourceTable = {
  claude: {
    rootDirs: (options, wslHomeDirs) =>
      claudeProjectsRootDirs({
        claudeProjectsDir: options.claudeProjectsDir,
        wslHomeDirs,
        claudeProfileProjectsDirs: options.claudeProfileProjectsDirs
      }),
    extensions: ['.jsonl'],
    directoryPredicate: isClaudeProjectBucketDirectory,
    dedupeRealRootDirs: true
  },
  codex: {
    rootDirs: (options, wslHomeDirs) => {
      const defaultHome = options.defaultCodexHomeDir ?? DEFAULT_CODEX_HOME_DIR
      const rank = (dir: string) => codexSessionRootRank(codexHomeForSessionsDir(dir, defaultHome))
      return uniqueCodexSessionsDirs([
        options.codexSessionsDir ?? codexHomeSessionsDir(),
        ...wslHomeSessionDirs('codex', wslHomeDirs),
        ...(options.additionalCodexSessionsDirs ?? [])
      ]).sort((a, b) => rank(a) - rank(b) || (a < b ? -1 : a > b ? 1 : 0))
    },
    extensions: ['.jsonl', '.zst'],
    filePredicate: (filePath) =>
      !filePath.toLowerCase().endsWith('.zst') ||
      /^rollout-.+\.jsonl\.zst$/.test(basename(filePath)),
    dedupeRealRootDirs: true
  },
  dsh: DSH_AGENT_SOURCE
}

export function sessionDeleteAgentSource(agent: AiVaultFileDeletableAgent): AiVaultAgentSource {
  if (agent === 'antigravity') {
    return ANTIGRAVITY_SESSION_SOURCE
  }
  const source = AI_VAULT_AGENT_SOURCES[agent]
  if (!source) {
    throw new Error(`Unsupported ai-vault delete agent: ${agent}`)
  }
  return source
}

export function sessionRowRootDirs(
  agent: AiVaultFileDeletableAgent,
  options: AiVaultScanOptions,
  wslHomeDirs: readonly string[]
): string[] {
  return sessionDeleteAgentSource(agent).rootDirs(options, wslHomeDirs)
}
