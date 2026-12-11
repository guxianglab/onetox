import type { GitBufferExecOptions } from './git-exec-options'
import { execFileCapture } from './process-capture/exec-file-capture'
import { resolveGitCommand } from './host-routing/git-command-resolution'
import { prepareWindowsHostGitEnvironment } from './host-routing/windows-host-git-environment'
import { baseGitProcessEnv } from './git-environment/git-process-env'
import { acquireGitAdmission, releaseGitAdmissionAfter } from './admission/git-subprocess-admission'
import {
  GitCommandTimeoutError,
  gitCommandTimeoutMs
} from '../../../shared/git/commands/git-command-timeout'
import { runUnlessGitCwdKnownMissing } from './host-routing/missing-git-spawn-cwd'

async function gitExecFileAsyncBufferResolved(
  args: string[],
  options: GitBufferExecOptions
): Promise<{ stdout: Buffer }> {
  const hostPathBeforeEnvReady =
    process.platform === 'win32' ? (process.env.Path ?? process.env.PATH) : undefined
  let resolved = resolveGitCommand(args, options)
  const environmentReady = prepareWindowsHostGitEnvironment(resolved, undefined, options.signal)
  if (environmentReady) {
    await environmentReady
    if (
      process.platform === 'win32' &&
      (process.env.Path ?? process.env.PATH) !== hostPathBeforeEnvReady
    ) {
      resolved = resolveGitCommand(args, options)
    }
  }
  const grant = await acquireGitAdmission({
    args,
    cwd: options.cwd,
    wslDistro: options.wslDistro,
    tier: options.admissionTier,
    signal: options.signal
  })
  const timeoutMs = gitCommandTimeoutMs(args, options.timeout, options.timeoutMsForTest)
  let termination: Promise<void> | null = null
  try {
    let reportTerminated: () => void = () => {}
    termination = new Promise<void>((resolve) => {
      reportTerminated = resolve
    })
    const { stdout } = await execFileCapture(resolved.binary, resolved.args, {
      cwd: resolved.cwd,
      ownedPosixGroup: process.platform !== 'win32',
      encoding: 'buffer',
      signal: options.signal,
      stdin: options.stdin,
      maxBuffer: options.maxBuffer,
      timeout: timeoutMs,
      env: baseGitProcessEnv(options.env),
      admissionTier: options.admissionTier,
      onChildTerminated: reportTerminated,
      // A buffered read holds only admission, so a lost worker ends it.
      workerLossEndsLifetime: true,
      ...(timeoutMs === undefined
        ? {}
        : { createTimeoutError: () => new GitCommandTimeoutError(timeoutMs) })
    })
    if (!Buffer.isBuffer(stdout)) {
      throw new Error('Git buffer capture returned text instead of bytes')
    }
    return { stdout }
  } finally {
    releaseGitAdmissionAfter(termination, grant)
  }
}

export function gitExecFileAsyncBuffer(
  args: string[],
  options: GitBufferExecOptions
): Promise<{ stdout: Buffer }> {
  return runUnlessGitCwdKnownMissing(options, () => gitExecFileAsyncBufferResolved(args, options))
}
