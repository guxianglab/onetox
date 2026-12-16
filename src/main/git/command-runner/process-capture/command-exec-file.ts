import {
  resolveWindowsPathExecutable,
  resolveWindowsPathExecutableIfPresent
} from '@orca/process-host/windows-path-executable'
import { isWindowsBatchScript } from '../../../../shared/shell/launch/windows-batch-spawn'
import { resolveWindowsCommand } from '../../../windows/windows-command-paths'
import { isMissingCommandBinaryError } from './exec-error'
import { execFileCapture } from './exec-file-capture'
import { spawnCommandCapture, type CommandExecOptions } from './spawn-command-capture'

function hasPathSeparator(command: string): boolean {
  return command.includes('/') || command.includes('\\')
}

function shouldRetryWindowsCommandShim(error: unknown, command: string): boolean {
  return (
    process.platform === 'win32' &&
    isMissingCommandBinaryError(error) &&
    !hasPathSeparator(command) &&
    !/\.[A-Za-z0-9]+$/.test(command)
  )
}

/** Resolved execution for a fixed binary and argv; never pass shell fragments. */
export async function commandExecFileAsync(
  command: string,
  args: string[],
  options: CommandExecOptions = {}
): Promise<{ stdout: string; stderr: string }> {
  const windowsCommand = resolveWindowsCommand(command, options.env)
  const binary =
    windowsCommand === command ? resolveWindowsPathExecutable(command, options.env) : windowsCommand
  if (isWindowsBatchScript(binary)) {
    return spawnCommandCapture(binary, args, {
      ...options,
      cwd: options.cwd
    })
  }
  try {
    const { stdout, stderr } = await execFileCapture(binary, args, {
      cwd: options.cwd,
      encoding: options.encoding ?? 'utf-8',
      maxBuffer: options.maxBuffer,
      timeout: options.timeout,
      env: options.env,
      signal: options.signal
    })
    return { stdout: stdout as string, stderr: stderr as string }
  } catch (error) {
    // Retry only a shim that exists: cmd.exe would turn an absent one into exit 1 and hide the ENOENT.
    const shim = shouldRetryWindowsCommandShim(error, command)
      ? resolveWindowsPathExecutableIfPresent(`${command}.cmd`, options.env)
      : null
    if (shim !== null) {
      return spawnCommandCapture(shim, args, {
        ...options,
        cwd: options.cwd
      })
    }
    throw error
  }
}
