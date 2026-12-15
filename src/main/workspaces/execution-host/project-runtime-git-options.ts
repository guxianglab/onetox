import type { Repo } from '../../../shared/repository/repo-types'
import type { ProjectRuntimeResolutionStore } from './local-project-runtime-resolution'

export type LocalProjectGitExecOptions = {
  cwd: string
  wslDistro?: string
}

export type LocalProjectWorktreeGitOptions = {
  wslDistro?: string
}

export type LocalProjectGhExecOptions = LocalProjectWorktreeGitOptions

/** Git always runs on the Windows host; no project runtime redirects it to a guest any more. */
export function getLocalProjectGitExecOptions(
  _store: ProjectRuntimeResolutionStore,
  repo: Repo
): LocalProjectGitExecOptions {
  return { cwd: repo.path }
}

export function getLocalProjectWorktreeGitOptions(
  _store: ProjectRuntimeResolutionStore,
  _repo: Repo
): LocalProjectWorktreeGitOptions {
  return {}
}

/** Worktree Git options extended for gh/glab callers; the ambient login is used. */
export function getLocalProjectGhExecOptions(
  _store: ProjectRuntimeResolutionStore,
  _repo: Repo
): LocalProjectGhExecOptions {
  return {}
}

/** Speculative prefetch falls back to host Git for unresolved runtimes instead of raising a repair error. */
export function getWorktreeCreatePrefetchGitOptions(
  _store: ProjectRuntimeResolutionStore,
  _repo: Repo
): LocalProjectWorktreeGitOptions {
  return {}
}

/** Reads run on the host: no project runtime directs Git to a guest anymore. */
export function getProjectRuntimeReadGitOptions(
  _store: ProjectRuntimeResolutionStore,
  _repo: Repo
): LocalProjectWorktreeGitOptions {
  return {}
}

export function getLocalProjectWorktreeGitOptionsForRuntime(
  _repo: Repo,
  _projectRuntime: unknown
): LocalProjectWorktreeGitOptions {
  return {}
}

/** Unresolved runtimes retain Windows-side worktree placement instead of blocking creation. */
export function getWorktreeMirrorDistro(
  _store: ProjectRuntimeResolutionStore,
  _repo: Repo
): string | undefined {
  return undefined
}

export function getWorktreeMirrorDistroForRuntime(_projectRuntime: unknown): string | undefined {
  return undefined
}
