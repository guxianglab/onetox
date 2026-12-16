/** Refuse shell overrides the execution host cannot honor; silently substituting a shell also misquotes its startup command. */
export function terminalShellOverrideRefusal(args: {
  shellOverride: string | undefined
  connectionId: string | null
  platform: NodeJS.Platform
  /** Retained for call-shape stability; the project runtime no longer picks a different machine. */
  projectRuntime?: unknown
  /** The cwd the PTY will spawn in, resolved the same way the spawn lanes resolve it. */
  cwd: string
  workspacePath: string
}): Error | null {
  if (!args.shellOverride) {
    return null
  }
  if (args.connectionId) {
    // The shell runs on the SSH host, whose platform and installed shells this runtime cannot see.
    return new Error(
      `This workspace runs its terminals over SSH, and OneTox cannot apply --shell ${args.shellOverride} there. No terminal was created. Omit --shell, or create the terminal on the execution host itself.`
    )
  }
  if (args.platform !== 'win32') {
    return new Error(
      `--shell ${args.shellOverride} names a Windows shell, and this execution host is ${args.platform}, which spawns the user's login shell. No terminal was created; omit --shell.`
    )
  }
  return null
}
