import type { WorkerThreadGitEnvRecipe } from './worker-thread-child-process-protocol'

// Kept local to worker-thread-child-process so the worker entry never pulls node-worker-daemon (~220 KB)
// or inflates node-worker-core. Parity with git-process-env.ts is enforced by git-process-env-worker.test.ts.

/** Apply a standard Git env recipe on the worker's live SHARE_ENV process.env without mutating it. */
export function applyWorkerGitEnvRecipe(
  recipe: WorkerThreadGitEnvRecipe,
  baseEnv: NodeJS.ProcessEnv = process.env,
  // Windows parity is enforced by the test; the recipe itself is platform-independent now.
  _platform: NodeJS.Platform = process.platform
): NodeJS.ProcessEnv {
  const next: NodeJS.ProcessEnv = { ...baseEnv }
  if (recipe.nonInteractive || recipe.untranslatedOutput) {
    next.LANGUAGE = 'en'
    next.LC_ALL = 'en_US.UTF-8'
    next.LANG = 'en_US.UTF-8'
    next.GIT_LITERAL_PATHSPECS = '0'
    next.GIT_GLOB_PATHSPECS = '0'
    next.GIT_NOGLOB_PATHSPECS = '0'
    next.GIT_ICASE_PATHSPECS = '0'
  }
  if (recipe.nonInteractive) {
    next.GIT_TERMINAL_PROMPT = '0'
    next.GIT_ASKPASS = next.GIT_ASKPASS ?? ''
    next.SSH_ASKPASS = next.SSH_ASKPASS ?? ''
    next.GCM_INTERACTIVE = 'never'
    if (!next.GIT_SSH_COMMAND && !next.GIT_SSH) {
      next.GIT_SSH_COMMAND = 'ssh -o BatchMode=yes'
    }
  }
  if (recipe.optionalLocksDisabled) {
    next.GIT_OPTIONAL_LOCKS = '0'
  }
  return next
}
