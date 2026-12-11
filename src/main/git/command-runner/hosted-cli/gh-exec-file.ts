import {
  classifyGhRateLimitBucket,
  createGhRateLimitBlockedError,
  getGhRateLimitBlockedUntilMs,
  ghRateLimitScopeKey,
  isGhPrimaryRateLimitStderr,
  isGhLocalOnlyCommand,
  isGhRateLimitProbe,
  notifyGhPrimaryRateLimit,
  type GhRateLimitBucket
} from './gh-rate-limit-breaker'
import { extractExecError, parseRetryAfterMs } from '../process-capture/exec-error'
import { execFileCaptureToTermination } from '../process-capture/exec-file-capture'
import { withBridgeCliDistroSlot } from './bridge-cli-distro-gate'
import { withConfiguredProxyEnv } from '../../../network/configured-proxy-child-env'
import { logHostedCliDeadlineKill } from './hosted-cli-deadline-log'
import type { GitExecOptions } from '../git-exec-options'
import { argsLookIdempotent } from './gh-idempotency'
import { GhExecutableAbsenceBatch } from './gh-executable-absence-batch'
import { applyGhHostToArgs, explicitGhHostname, explicitGhRepoHostname } from './gh-host-args'
import { isGhBoundAccountError, resolveBoundGhExecEnv } from './gh-bound-account-env'
import {
  assertGhCallActive,
  createGhLogicalLifetime,
  type GhCaptureLifetimeHooks
} from './gh-capture-lifetime'
import {
  defaultGhExecTimeoutMs,
  isTransientGhError,
  sleep,
  GH_RETRY_AFTER_MAX_MS,
  GH_RETRY_DELAYS_MS
} from './gh-retry-policy'

/** A locally resolved CLI invocation: gh runs on the host; guests are gone. */
export type ResolvedCommand = {
  binary: string
  args: string[]
  cwd?: string
}

// cwd is optional; wslDistro routes global calls when Windows has no host gh binary.
// Retry only idempotent calls: a failed response can follow a completed write.
export type GhExecOptions = Omit<GitExecOptions, 'cwd' | 'stdin'> & {
  stdin?: string | Uint8Array
  cwd?: string
  wslDistro?: string
  idempotent?: boolean
  // Pin API/repo shorthand to its host, including GHES, and scope rate-limit state there.
  host?: string
  /** Per-project account binding; the runner resolves and injects a child-only token. */
  ghAccount?: { host: string; user: string }
}

function nonInteractiveGhEnv(env: NodeJS.ProcessEnv = process.env): NodeJS.ProcessEnv {
  return {
    ...env,
    GH_PROMPT_DISABLED: env.GH_PROMPT_DISABLED ?? '1',
    // Why: gh 2.91-2.92 detach `gh send-telemetry` without a console, so its tzutil child flashes a window on Windows.
    GH_TELEMETRY: env.GH_TELEMETRY ?? 'false'
  }
}

function ghRateLimitScope(
  args: readonly string[],
  options: GhExecOptions
): string {
  // Explicit argv hosts determine the actual request and therefore its breaker scope.
  const host =
    explicitGhHostname(args) ??
    options.host ??
    explicitGhRepoHostname(args) ??
    options.env?.GH_HOST ??
    process.env.GH_HOST ??
    'github.com'
  const accountUser = args[0] === 'auth' ? undefined : options.ghAccount?.user
  return ghRateLimitScopeKey('native', host, accountUser)
}

function assertGhRateLimitScopeAvailable(
  args: readonly string[],
  options: GhExecOptions,
  bucket: GhRateLimitBucket,
  exemptProbe: boolean
): void {
  if (exemptProbe) {
    return
  }
  const blockedUntilMs = getGhRateLimitBlockedUntilMs(
    bucket,
    Date.now(),
    ghRateLimitScope(args, options)
  )
  if (blockedUntilMs !== null) {
    throw createGhRateLimitBlockedError(bucket, blockedUntilMs)
  }
}

/** Execute gh with bounded retries for transient failures on idempotent calls. */
export async function ghExecFileAsync(
  args: string[],
  options: GhExecOptions = {},
  lifetimeHooks?: GhCaptureLifetimeHooks
): Promise<{ stdout: string; stderr: string }> {
  const { stdout, stderr } = await ghExecFileWithScopeAsync(args, options, lifetimeHooks)
  return { stdout, stderr }
}

/** Includes the successful runtime's breaker scope after any host/WSL fallback. */
export async function ghExecFileWithScopeAsync(
  args: string[],
  options: GhExecOptions = {},
  lifetimeHooks?: GhCaptureLifetimeHooks
): Promise<{ stdout: string; stderr: string; rateLimitScope: string }> {
  // Why: retry safety must reflect the original call even when fallbacks replace the resolved command.
  const idempotent = options.idempotent ?? argsLookIdempotent(args)
  // Legacy bound calls may omit host; pin it before selecting token variables or qualifying argv.
  if (options.ghAccount && !options.host?.trim() && args[0] !== 'auth') {
    options = { ...options, host: options.ghAccount.host.trim().toLowerCase() }
  }
  args = applyGhHostToArgs(args, options.host)
  const resolved: ResolvedCommand = {
    binary: 'gh',
    args,
    ...(options.cwd ? { cwd: options.cwd } : {})
  }
  const command = resolved
  // Skip blocked API buckets; exempt reset probes and local token reads, and isolate host quotas.
  const rateLimitBucket = classifyGhRateLimitBucket(args)
  const rateLimitExempt = isGhRateLimitProbe(args) || isGhLocalOnlyCommand(args)
  let boundEnv: NodeJS.ProcessEnv | undefined = options.env
  let boundEnvResolved = false
  // Preserve synchronous spawning for unbound calls so immediate aborts still have a child to kill.
  const ensureBoundEnv = (hooks?: GhCaptureLifetimeHooks): Promise<void> | null => {
    if (boundEnvResolved) {
      return null
    }
    if (!options.ghAccount || args[0] === 'auth') {
      boundEnv = options.env
      boundEnvResolved = true
      return null
    }
    return resolveBoundGhExecEnv(options, resolved, args, hooks).then((env) => {
      boundEnv = env
      boundEnvResolved = true
    })
  }
  const timeoutMs = options.timeout ?? defaultGhExecTimeoutMs(options.env)
  assertGhRateLimitScopeAvailable(args, options, rateLimitBucket, rateLimitExempt)
  let lastError: unknown
  for (let attempt = 0; attempt <= GH_RETRY_DELAYS_MS.length; attempt++) {
    const lifetime = lifetimeHooks ? createGhLogicalLifetime(lifetimeHooks) : null
    if (lifetime) {
      lifetimeHooks?.onTerminationPending(lifetime.terminated)
    }
    try {
      if (lifetime) {
        assertGhCallActive(options.signal)
      }
      const boundEnvReady = ensureBoundEnv(lifetime?.hooks)
      if (boundEnvReady) {
        await boundEnvReady
        // Why: the breaker may have tripped while the token resolved.
        assertGhRateLimitScopeAvailable(args, options, rateLimitBucket, rateLimitExempt)
      }
      if (lifetime) {
        await lifetime.waitPending(options.signal)
      }
      const availability = GhExecutableAbsenceBatch.assertAvailable(
        resolved,
        boundEnv ?? options.env ?? process.env
      )
      if (availability) {
        await availability
      }
      const { stdout, stderr } = await withBridgeCliDistroSlot(
        { binary: command.binary, wsl: null },
        { signal: options.signal, timeoutMs, urgent: !idempotent },
        (remainingMs) =>
          // gh may be a shim chain; terminate the whole tree so descendants cannot outlive the deadline.
          execFileCaptureToTermination(
            command.binary,
            command.args,
            {
              cwd: command.cwd,
              encoding: (options.encoding ?? 'utf-8') as BufferEncoding,
              maxBuffer: options.maxBuffer,
              timeout: remainingMs,
              env: nonInteractiveGhEnv(withConfiguredProxyEnv(boundEnv ?? options.env)),
              signal: options.signal,
              stdin: options.stdin,
              // gh holds no mutation fence, so a lost worker ends its lifetime as a termination does.
              onChildTerminated: lifetime?.capture(),
              workerLossEndsLifetime: true,
              onDeadlineKill: () => logHostedCliDeadlineKill('gh', command.binary, args, timeoutMs)
            }
          )
      )
      if (lifetime) {
        await lifetime.waitPending(options.signal)
      }
      GhExecutableAbsenceBatch.recordSuccess(resolved, boundEnv ?? options.env ?? process.env)
      return {
        // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: Capture decodes stdout with the requested string encoding above.
        stdout: stdout as string,
        // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: Capture decodes stderr with the requested string encoding above.
        stderr: stderr as string,
        rateLimitScope: ghRateLimitScope(args, options)
      }
    } catch (err) {
      if (lifetime) {
        try {
          await lifetime.waitPending(options.signal)
        } catch (waitError) {
          if (!options.signal?.aborted) {
            throw err
          }
          if (
            waitError instanceof Error &&
            err &&
            typeof err === 'object' &&
            'outputTruncated' in err &&
            typeof err.outputTruncated === 'boolean'
          ) {
            Object.assign(waitError, { outputTruncated: err.outputTruncated })
          }
          throw waitError
        }
      }
      lastError = err
      if (isGhBoundAccountError(err)) {
        throw err
      }
      const { stderr } = extractExecError(err)
      if (isGhPrimaryRateLimitStderr(stderr)) {
        notifyGhPrimaryRateLimit(rateLimitBucket, ghRateLimitScope(args, options))
      }
      const isLastAttempt = attempt >= GH_RETRY_DELAYS_MS.length
      if (idempotent && !isLastAttempt && isTransientGhError(stderr)) {
        // Honor Retry-After, capped to keep IPC bounded.
        const retryAfterMs = parseRetryAfterMs(stderr)
        const delayMs =
          retryAfterMs !== null
            ? Math.min(retryAfterMs, GH_RETRY_AFTER_MAX_MS)
            : GH_RETRY_DELAYS_MS[attempt]
        await sleep(delayMs, options.signal)
        continue
      }
      await GhExecutableAbsenceBatch.recordMissing(
        resolved,
        boundEnv ?? options.env ?? process.env,
        err
      )
      throw err
    } finally {
      lifetime?.seal()
    }
  }
  throw lastError
}
