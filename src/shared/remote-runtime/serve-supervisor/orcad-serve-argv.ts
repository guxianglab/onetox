/** Share the CLI's exact Electron --serve-* and plain orcad argv with runtime tests; flags previously vanished at this boundary (#30120). */
export type ServeOrcaAppArgs = {
  json?: boolean
  recipeJson?: boolean
  projectRoot?: string | null
  /** Starts Electron serve despite a remembered macOS startup abort in this environment. */
  force?: boolean
  /** Restart the server under a service manager instead of exiting with it; never inferred. */
  supervise?: boolean
}

/** Serialize optional serve flags for either the CLI or Electron's internal argv form. */
export function serveOptionArgs(args: ServeOrcaAppArgs, prefix: '--' | '--serve-'): string[] {
  return [
    ...(args.json ? [`${prefix}json`] : []),
    ...(args.recipeJson && args.projectRoot
      ? [`${prefix}recipe-json`, `${prefix}project-root`, args.projectRoot]
      : [])
  ]
}

/** Plain orcad argv for the given serve options; orcad serves its local IPC only. */
export function orcadServeArgs(args: ServeOrcaAppArgs, webClientRoot?: string): string[] {
  return [
    ...serveOptionArgs(args, '--'),
    ...(webClientRoot ? ['--web-client-root', webClientRoot] : [])
  ]
}
