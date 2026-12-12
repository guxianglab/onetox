// Electron is unavailable in main-process worker threads too (verified Electron 43); scan their graphs rather than trusting entry comments.
export const WORKER_THREAD_ENTRY_NAMES = [
  'runtime-environment-store-worker-entry',
  'warp-theme-parser-worker',
  'foreign-sqlite-reader-entry',
  'agent-identity-worker-entry',
  'bots-db-worker-entry',
  'orchestration-reader-entry',
  'journal-sql-worker-entry',
  'journal-sql-reader-entry',
  'port-scan-command-worker-entry',
  'command-path-directory-worker-entry',
  'worker-thread-child-process-entry',
  ...(['workspace-space-scan', 'worktree-stat'] as const).map(
    (n) => `${n}-worker-entry` as const
  ),
  'cdp-screenshot-stitch-worker-entry',
  ...(['backup', 'writer'] as const).map((kind) => `profile-state-${kind}-worker-entry` as const),
  'plugin-source-transpile-worker-entry',
  'worktree-catalog-worker-entry'
] as const
