import type { GitRuntimeOptions } from '../command-runner/git-runtime-options'

export function gitRuntimeOptionsKey(_options: GitRuntimeOptions): readonly unknown[] {
  return []
}
