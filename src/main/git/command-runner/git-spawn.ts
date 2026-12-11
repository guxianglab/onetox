import type { ChildProcess, SpawnOptions } from 'node:child_process'
import { spawnNativeProcess } from '@orca/process-host/native-process-spawn'
import { recordSubprocessSpawn } from '../../diagnostics/main-thread-churn-probe'
import { createAbortError } from './process-capture/abort-error'
import { resolveGitCommand } from './host-routing/git-command-resolution'
import { baseGitProcessEnv } from './git-environment/git-process-env'
import { prepareWindowsHostGitEnvironment } from './host-routing/windows-host-git-environment'
import type { GitAdmissionTier } from '../../../shared/rpc-contract/source-control/git-admission-tier-params'
import { acquireGitAdmission } from './admission/git-subprocess-admission'
import { classifyGitCommand } from '../../../shared/git/commands/git-command-classification'
import { buildNetworkSshPolicyEnv } from './git-environment/git-ssh-policy-env'

export type GitSpawnOptions = SpawnOptions & {
  cwd: string
  /** Kept for call-site compatibility; local Git always runs on the host. */
  wslDistro?: string
  /** Kept for call-site compatibility; there is no runtime routing anymore. */
  hostGit?: true
  admissionTier?: GitAdmissionTier
}

export async function gitSpawnAfterWindowsEnvironmentReady(
  args: string[],
  options: GitSpawnOptions
): Promise<ChildProcess> {
  if (options.signal?.aborted) {
    throw createAbortError()
  }
  const resolved = resolveGitCommand(args, {
    cwd: options.cwd,
    ...(options.env ? { env: options.env } : {})
  })
  const env = await (prepareWindowsHostGitEnvironment(resolved, options.env, options.signal) ??
    options.env)
  if (options.signal?.aborted) {
    throw createAbortError()
  }
  const policyEnv =
    classifyGitCommand(args) === 'network'
      ? (await buildNetworkSshPolicyEnv({ ...options, env }, args)).env
      : env
  return withGitAdmission(
    args,
    policyEnv === options.env ? options : { ...options, env: policyEnv }
  )
}

export async function withGitAdmission(
  args: string[],
  options: GitSpawnOptions,
  spawnChild?: () => ChildProcess
): Promise<ChildProcess> {
  const spawnRouted = spawnChild ?? (() => gitSpawn(args, options))
  let grant: Awaited<ReturnType<typeof acquireGitAdmission>> | null = null
  try {
    grant = await acquireGitAdmission({
      args,
      cwd: options.cwd,
      wslDistro: options.wslDistro,
      tier: options.admissionTier,
      signal: options.signal
    })
    if (options.signal?.aborted) {
      grant.release()
      throw createAbortError()
    }
    const child = spawnRouted()
    let finalized = false
    const finalize = (): void => {
      if (finalized) {
        return
      }
      finalized = true
      child.off('error', handleError)
      child.off('close', handleClose)
      grant?.release()
    }
    const handleError = (): void => {
      if (!child.pid) {
        finalize()
      }
    }
    const handleClose = (): void => {
      finalize()
    }
    child.on('error', handleError)
    child.once('close', handleClose)
    return child
  } catch (error) {
    grant?.release()
    throw error
  }
}

export function gitSpawn(args: string[], callerOptions: GitSpawnOptions): ChildProcess {
  const {
    wslDistro: _wslDistro,
    admissionTier: _admissionTier,
    hostGit: _hostGit,
    ...spawnOptions
  } = callerOptions
  const resolved = resolveGitCommand(args, {
    cwd: callerOptions.cwd,
    ...(spawnOptions.env ? { env: spawnOptions.env } : {})
  })
  return spawnNativeProcess(
    resolved.binary,
    resolved.args,
    {
      ...spawnOptions,
      env: baseGitProcessEnv(spawnOptions.env ?? process.env),
      windowsHide: true,
      cwd: resolved.cwd
    },
    undefined,
    recordSubprocessSpawn
  )
}
