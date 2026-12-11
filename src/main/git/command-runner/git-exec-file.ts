import {
  resolveGitFetchHeadCommand,
  runWithGitFetchHeadLock
} from '../../../shared/git/fetch/git-fetch-head-lock'
import { retryGitFetchRefRace } from '../../../shared/git/fetch/git-fetch-ref-race'
import type { ResolvedCommand } from './host-routing/git-command-resolution'
import type { GitExecOptions } from './git-exec-options'
import { execFileCapture, execFileCaptureToTermination } from './process-capture/exec-file-capture'
import { resolveGitCommand } from './host-routing/git-command-resolution'
import { prepareWindowsHostGitEnvironment } from './host-routing/windows-host-git-environment'
import { buildNetworkSshPolicyEnv } from './git-environment/git-ssh-policy-env'
import {
  gitOptionalLocksDisabledEnv,
  nonInteractiveGitEnv,
  type GitEnvRecipe
} from './git-environment/git-process-env'
import { acquireGitAdmission, releaseGitAdmissionAfter } from './admission/git-subprocess-admission'
import {
  GitCommandTimeoutError,
  gitCommandTimeoutMs
} from '../../../shared/git/commands/git-command-timeout'
import {
  classifyGitCommand,
  findGitSubcommandIndex
} from '../../../shared/git/commands/git-command-classification'
import { createAbortError } from './process-capture/abort-error'
import { runUnlessGitCwdKnownMissing } from './host-routing/missing-git-spawn-cwd'
import { trackGitWorktreeMutation } from './git-worktree-mutation-state'
import { trackGitRefMutation } from './git-ref-mutation-state'

async function gitExecFileAsyncUnlocked(
  args: string[],
  options: GitExecOptions,
  terminationState: { current: Promise<void> | null }
): Promise<{ stdout: string; stderr: string }> {
  if (options.onStderr && options.terminationBarrier) {
    throw new Error('onStderr is not supported with terminationBarrier.')
  }
  if (options.allowTruncatedOutput && !options.terminationBarrier) {
    throw new Error('allowTruncatedOutput requires terminationBarrier.')
  }
  let effectiveOptions = options
  const hostPathBeforeEnvReady =
    process.platform === 'win32' ? (process.env.Path ?? process.env.PATH) : undefined
  let resolved = resolveGitCommand(args, effectiveOptions)
  const environmentReady = prepareWindowsHostGitEnvironment(
    resolved,
    effectiveOptions.env,
    options.signal
  )
  if (environmentReady) {
    const env = await environmentReady
    const envChanged = env !== effectiveOptions.env
    const hostPathChanged =
      process.platform === 'win32' &&
      (process.env.Path ?? process.env.PATH) !== hostPathBeforeEnvReady
    if (envChanged) {
      effectiveOptions = { ...effectiveOptions, env }
    }
    if (envChanged || hostPathChanged) {
      resolved = resolveGitCommand(args, effectiveOptions)
    }
  }
  const isNetworkCommand =
    effectiveOptions.useConfiguredSshCommandForNetwork || classifyGitCommand(args) === 'network'
  const policy: {
    env?: NodeJS.ProcessEnv
    gitEnvRecipe?: GitEnvRecipe
    mode: Awaited<ReturnType<typeof buildNetworkSshPolicyEnv>>['mode']
  } = isNetworkCommand
    ? await buildNetworkSshPolicyEnv(effectiveOptions, args).then((networkPolicy) =>
        effectiveOptions.optionalLocksDisabled
          ? { ...networkPolicy, env: gitOptionalLocksDisabledEnv(networkPolicy.env) }
          : networkPolicy
      )
    : effectiveOptions.env === undefined
      ? {
          gitEnvRecipe: {
            nonInteractive: true,
            ...(effectiveOptions.optionalLocksDisabled ? { optionalLocksDisabled: true } : {})
          },
          mode: 'default'
        }
      : {
          env: effectiveOptions.optionalLocksDisabled
            ? gitOptionalLocksDisabledEnv(nonInteractiveGitEnv(effectiveOptions.env))
            : nonInteractiveGitEnv(effectiveOptions.env),
          mode: 'default'
        }
  const grant = options.admissionExempt
    ? { queueWaitMs: 0, release: () => {} }
    : await acquireGitAdmission({
        args,
        cwd: options.cwd,
        wslDistro: options.wslDistro,
        tier: options.admissionTier,
        admissionClass: options.admissionClass,
        signal: options.admissionSignal ?? options.signal
      })
  const timeoutMs = gitCommandTimeoutMs(args, options.timeout, options.timeoutMsForTest)
  const readOnly = classifyGitCommand(args) === 'read'
  // ls-remote is network but writes nothing, so like a read it holds no fence past its worker.
  const holdsNoFence = readOnly || args[findGitSubcommandIndex(args)] === 'ls-remote'
  // Set once a child's worker is lost: its permit is back in the pool, so nothing may replay on it.
  let workerLost = false
  const capture = (
    command: ResolvedCommand
  ): Promise<{ stdout: string | Buffer; stderr: string | Buffer }> => {
    options.observeGitRuntime?.('host')
    let reportTerminated: () => void = () => {}
    terminationState.current = new Promise<void>((resolve) => {
      reportTerminated = resolve
    })
    options.observeChildTermination?.(terminationState.current, !readOnly)
    let reportTreeVerified: (() => void) | undefined
    if (options.observeTreeTermination) {
      const tree = Promise.withResolvers<void>()
      reportTreeVerified = tree.resolve
      options.observeTreeTermination(tree.promise)
    }
    const captureOptions = {
      cwd: command.cwd,
      ownedPosixGroup: process.platform !== 'win32',
      encoding: (options.encoding ?? 'utf-8') as BufferEncoding,
      maxBuffer: options.maxBuffer,
      timeout: timeoutMs,
      stdin: options.stdin,
      ...(policy.env !== undefined ? { env: policy.env } : {}),
      ...(policy.gitEnvRecipe ? { gitEnvRecipe: policy.gitEnvRecipe } : {}),
      signal: options.signal,
      terminationBarrier: options.terminationBarrier,
      admissionTier: options.admissionTier,
      spawnOnWorkerThread: options.spawnOnWorkerThread,
      ...(options.canStart && { canStart: options.canStart }),
      onChildTerminated: reportTerminated,
      onWorkerLost: () => {
        workerLost = true
        if (!holdsNoFence) {
          grant.release()
        }
      },
      workerLossEndsLifetime: holdsNoFence,
      ...(options.onStderr && { onStderr: options.onStderr }),
      ...(timeoutMs !== undefined && {
        createTimeoutError: () => new GitCommandTimeoutError(timeoutMs)
      })
    }
    const captured = options.terminationBarrier
      ? execFileCaptureToTermination(
          command.binary,
          command.args,
          {
            ...captureOptions,
            allowTruncatedOutput: options.allowTruncatedOutput,
            onTreeTerminationVerified: reportTreeVerified
          },
          undefined
        )
      : execFileCapture(command.binary, command.args, captureOptions)
    return captured
  }
  const runCapturedCommand = async (): Promise<{ stdout: string; stderr: string }> => {
    const { stdout, stderr } = await capture(resolved)
    return { stdout: stdout as string, stderr: stderr as string }
  }
  try {
    options.admissionSignal?.throwIfAborted()
    if (options.canStart?.() === false || (await options.beforeStart?.()) === false) {
      throw createAbortError()
    }
    return await runCapturedCommand()
  } catch (error) {
    if (workerLost) {
      throw error
    }
    return await retryGitFetchRefRace(
      args,
      error,
      runCapturedCommand,
      () => terminationState.current,
      options.signal,
      // A replay after a lost worker would run on a permit already returned.
      () => !workerLost && options.canStart?.() !== false
    )
  } finally {
    releaseGitAdmissionAfter(terminationState.current, grant)
  }
}

export function gitExecFileAsync(args: string[], options: GitExecOptions) {
  const releaseMutation = trackGitWorktreeMutation(args, options)
  const releaseRefMutation = trackGitRefMutation(args, options.stdin)
  const terminationState: { current: Promise<void> | null } = { current: null }
  const command = resolveGitFetchHeadCommand(args, options.cwd)
  // Missing folders start no child.
  const result = runUnlessGitCwdKnownMissing(options, () =>
    command.needsLock
      ? runWithGitFetchHeadLock(
          command.cwd,
          options.signal,
          () => gitExecFileAsyncUnlocked(args, options, terminationState),
          command.gitDir,
          process.platform === 'win32' ? () => terminationState.current : undefined
        )
      : gitExecFileAsyncUnlocked(args, options, terminationState)
  )
  return result.finally(() => {
    // A timed-out caller can settle before its child exits.
    if (terminationState.current) {
      void terminationState.current.then(releaseMutation)
      void terminationState.current.then(releaseRefMutation)
    } else {
      releaseMutation()
      releaseRefMutation()
    }
  })
}

export { gitExecFileAsyncBuffer } from './git-exec-file-buffer'
