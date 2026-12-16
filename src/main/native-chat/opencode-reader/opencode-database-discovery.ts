import { basename, join } from 'node:path'
import { wslGatedReaddir, wslGatedStat } from '../transcript-filesystem/wsl-transcript-fs-access'
import {
  resolveOpenCodeDataDirectory,
  resolveOpenCodeDatabasePath
} from '../../opencode/accounts/opencode-data-directory'

type OpenCodeDatabaseOverride = {
  isConfigured: boolean
  path: string | null
}

function getOpenCodeDatabaseOverride(environment: NodeJS.ProcessEnv): OpenCodeDatabaseOverride {
  const raw = environment.OPENCODE_DB?.trim()
  if (!raw) {
    return { isConfigured: false, path: null }
  }
  return {
    isConfigured: true,
    path: resolveOpenCodeDatabasePath(environment)
  }
}

export async function listOpenCodeDatabases(
  onFsError?: (path: string, error: unknown) => void,
  signal?: AbortSignal,
  environment: NodeJS.ProcessEnv = process.env
): Promise<string[]> {
  const dataDirectory = resolveOpenCodeDataDirectory(environment)
  const databaseOverride = getOpenCodeDatabaseOverride(environment)
  if (databaseOverride.isConfigured) {
    if (!databaseOverride.path) {
      return []
    }
    try {
      return (await wslGatedStat(databaseOverride.path, 'scan', signal)).isFile()
        ? [databaseOverride.path]
        : []
    } catch (error) {
      signal?.throwIfAborted()
      onFsError?.(databaseOverride.path, error)
      return []
    }
  }

  return listOpenCodeDatabasesInDirectory(dataDirectory, signal, onFsError)
}

export async function listOpenCodeDatabasesInDirectory(
  dataDirectory: string,
  signal?: AbortSignal,
  onFsError?: (path: string, error: unknown) => void
): Promise<string[]> {
  try {
    const entries = await wslGatedReaddir(dataDirectory, 'scan', signal)
    return entries
      .filter((entry) => entry.isFile() && /^opencode(?:-[A-Za-z0-9_.-]+)?\.db$/.test(entry.name))
      .map((entry) => join(dataDirectory, entry.name))
      .sort()
  } catch (error) {
    signal?.throwIfAborted()
    onFsError?.(dataDirectory, error)
    return []
  }
}

export function compareOpenCodeClaimPriority(left: string, right: string): number {
  // Prefer the live canonical database over stale copies; path order breaks remaining ties.
  const leftRank = basename(left).toLowerCase() === 'opencode.db' ? 0 : 1
  const rightRank = basename(right).toLowerCase() === 'opencode.db' ? 0 : 1
  if (leftRank !== rightRank) {
    return leftRank - rightRank
  }
  return left < right ? -1 : left > right ? 1 : 0
}
