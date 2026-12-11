import {
  commandLineLength,
  MAX_COMMAND_LINE_CHARS
} from '../../../shared/shell/launch/windows-command-line-budget'
import { resolveGitCommand } from '../command-runner/host-routing/git-command-resolution'
import type { GitRuntimeOptions } from '../command-runner/git-runtime-options'

/** Ceiling on argv entries per invocation. */
const BULK_CHUNK_SIZE = 100

// Use half macOS's 256KB ARG_MAX floor, leaving space for the environment on native hosts.
const POSIX_COMMAND_LINE_BUDGET = 128_000

export function literalPathspec(
  filePath: string,
  _worktreePath: string,
  _options: GitRuntimeOptions
): string {
  return `:(literal)${filePath}`
}

/** The path as Git prints it in status output: '/' wherever the host treats '\\' as a separator. */
export function gitReportedPath(
  filePath: string,
  _worktreePath: string,
  _options: GitRuntimeOptions
): string {
  return process.platform === 'win32' ? filePath.replace(/\\/g, '/') : filePath
}

/** Measure the resolved line so chunking sees the real spawn length, not raw argv length. */
function finishedCommandLineLength(args: readonly string[], worktreePath: string): number {
  const resolved = resolveGitCommand([...args], { cwd: worktreePath })
  return commandLineLength([resolved.binary, ...resolved.args])
}

/**
 * Split at whole pathspecs using the resolved command-line budget; oversized single paths still ship alone.
 * Earlier chunks remain applied on failure; per-path operations are idempotent, so retrying converges.
 */
export function bulkPathspecCommands(
  leadingArgs: readonly string[],
  filePaths: readonly string[],
  worktreePath: string,
  options: GitRuntimeOptions,
  pathSource: 'host' | 'git' | ((filePath: string) => string) = 'host'
): string[][] {
  // Budget belongs to the host that spawns; the overhead measured above belongs to the transport.
  const budget = process.platform === 'win32' ? MAX_COMMAND_LINE_CHARS : POSIX_COMMAND_LINE_BUDGET
  const baseLength = finishedCommandLineLength(leadingArgs, worktreePath)
  const commands: string[][] = []
  let pathspecs: string[] = []
  let length = baseLength
  for (const filePath of filePaths) {
    const pathspec =
      typeof pathSource === 'function'
        ? pathSource(filePath)
        : pathSource === 'git'
          ? `:(literal)${filePath}`
          : literalPathspec(filePath, worktreePath, options)
    const cost =
      finishedCommandLineLength([...leadingArgs, pathspec], worktreePath) - baseLength
    if (pathspecs.length > 0 && (pathspecs.length >= BULK_CHUNK_SIZE || length + cost > budget)) {
      commands.push([...leadingArgs, ...pathspecs])
      pathspecs = []
      length = baseLength
    }
    pathspecs.push(pathspec)
    length += cost
  }
  if (pathspecs.length > 0) {
    commands.push([...leadingArgs, ...pathspecs])
  }
  return commands
}
