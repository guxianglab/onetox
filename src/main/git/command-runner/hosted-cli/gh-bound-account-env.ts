import type { GhExecOptions, ResolvedCommand } from './gh-exec-file'
import { collectGhArgvHostSignals } from './gh-host-args'
import type { GhCaptureLifetimeHooks } from './gh-capture-lifetime'

const GH_BOUND_ACCOUNT_ERROR_CODES = new Set([
  'gh_bound_account_unavailable',
  'gh_bound_account_host_mismatch',
  'gh_multi_account_unsupported'
])

/** True for the fail-closed errors raised while resolving a bound account, before any gh child ran. */
export function isGhBoundAccountError(error: unknown): boolean {
  return Boolean(
    error &&
    typeof error === 'object' &&
    'code' in error &&
    typeof error.code === 'string' &&
    GH_BOUND_ACCOUNT_ERROR_CODES.has(error.code)
  )
}

function createGhBoundAccountUnavailableError(binding: { host: string; user: string }): Error {
  return Object.assign(
    new Error(`gh credential store unavailable for bound account ${binding.user}@${binding.host}`),
    { code: 'gh_bound_account_unavailable' }
  )
}

function createGhBoundAccountHostMismatchError(
  binding: { host: string; user: string },
  requestedHost: string | undefined
): Error {
  return Object.assign(
    new Error(
      `gh bound account ${binding.user}@${binding.host} does not match requested host ${requestedHost ?? '(none)'}`
    ),
    { code: 'gh_bound_account_host_mismatch' }
  )
}

/** Pin the host and inject the bound account token into this child only. */
export async function resolveBoundGhExecEnv(
  options: GhExecOptions,
  _resolved: ResolvedCommand,
  args: readonly string[],
  _hooks?: GhCaptureLifetimeHooks
): Promise<NodeJS.ProcessEnv | undefined> {
  const binding = options.ghAccount
  if (!binding || args[0] === 'auth') {
    return options.env
  }
  const optionsHost = options.host?.trim().toLowerCase()
  if (optionsHost && optionsHost !== binding.host) {
    throw createGhBoundAccountHostMismatchError(binding, options.host)
  }
  for (const host of collectGhArgvHostSignals(args)) {
    if (host !== binding.host) {
      throw createGhBoundAccountHostMismatchError(binding, host)
    }
  }
  // The gh credential store was removed with the GitHub integration; bound calls fail closed
  // rather than silently falling back to the ambient login.
  throw createGhBoundAccountUnavailableError(binding)
}
