import { withConfiguredProxyEnv } from '../../../network/configured-proxy-child-env'
import { extractExecError, parseRetryAfterMs } from '../process-capture/exec-error'
import { isHostCommandMissing } from './github-cli-host-fallback'
import { execFileCaptureToTermination } from '../process-capture/exec-file-capture'
import { withBridgeCliDistroSlot } from './bridge-cli-distro-gate'
import { logHostedCliDeadlineKill } from './hosted-cli-deadline-log'
import type { GitExecOptions } from '../git-exec-options'
import { argsLookIdempotent } from './gh-idempotency'
import {
  isTransientGhError,
  sleep,
  GH_RETRY_AFTER_MAX_MS,
  GH_RETRY_DELAYS_MS
} from './gh-retry-policy'

const DEFAULT_GLAB_EXEC_TIMEOUT_MS = 30_000

export type GlabExecOptions = Omit<GitExecOptions, 'cwd'> & {
  cwd?: string
  wslDistro?: string
  idempotent?: boolean
  allowDefaultWslFallback?: boolean
}

/** glab rejects --hostname host:port; use GITLAB_HOST for ported self-hosted instances. */
export function redirectPortedHostnameToEnv(
  args: string[],
  options: GlabExecOptions
): { args: string[]; options: GlabExecOptions } {
  const i = args.indexOf('--hostname')
  if (i === -1 || i + 1 >= args.length) {
    return { args, options }
  }
  const host = args[i + 1]
  if (!/^[^/\s]+:\d+$/.test(host)) {
    return { args, options }
  }
  const env: NodeJS.ProcessEnv = { ...(options.env ?? process.env), GITLAB_HOST: host }
  return {
    args: [...args.slice(0, i), ...args.slice(i + 2)],
    options: { ...options, env }
  }
}

export async function glabExecFileAsync(
  args: string[],
  options: GlabExecOptions = {}
): Promise<{ stdout: string; stderr: string }> {
  ;({ args, options } = redirectPortedHostnameToEnv(args, options))
  const env = withConfiguredProxyEnv(options.env)
  const command = {
    binary: 'glab',
    wsl: null,
    args,
    ...(options.cwd ? { cwd: options.cwd } : {})
  }
  const timeoutMs = options.timeout ?? DEFAULT_GLAB_EXEC_TIMEOUT_MS
  let lastError: unknown
  for (let attempt = 0; attempt <= GH_RETRY_DELAYS_MS.length; attempt++) {
    try {
      const { stdout, stderr } = await withBridgeCliDistroSlot(
        command,
        {
          signal: options.signal,
          timeoutMs,
          urgent: !(options.idempotent ?? argsLookIdempotent(args))
        },
        (remainingMs) =>
          // Kill the whole shim tree so descendants cannot outlive the deadline.
          execFileCaptureToTermination(
            command.binary,
            command.args,
            {
              cwd: command.cwd,
              encoding: (options.encoding ?? 'utf-8') as BufferEncoding,
              maxBuffer: options.maxBuffer,
              timeout: remainingMs,
              env,
              signal: options.signal,
              onDeadlineKill: () =>
                logHostedCliDeadlineKill('glab', command.binary, args, timeoutMs)
            }
          )
      )
      return { stdout: stdout as string, stderr: stderr as string }
    } catch (err) {
      lastError = err
      const { stderr } = extractExecError(err)
      const isLastAttempt = attempt >= GH_RETRY_DELAYS_MS.length
      // Never retry a write that GitLab may already have applied.
      const idempotent = options.idempotent ?? argsLookIdempotent(args)
      if (idempotent && !isLastAttempt && isTransientGhError(stderr)) {
        const retryAfterMs = parseRetryAfterMs(stderr)
        const delayMs =
          retryAfterMs !== null
            ? Math.min(retryAfterMs, GH_RETRY_AFTER_MAX_MS)
            : GH_RETRY_DELAYS_MS[attempt]
        await sleep(delayMs, options.signal)
        continue
      }
      throw err
    }
  }
  throw lastError
}
