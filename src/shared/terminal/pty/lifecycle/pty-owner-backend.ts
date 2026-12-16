export type PtyOwnerBackend = 'posix-pty' | 'windows-conpty'

export function resolvePtyOwnerBackend(args: {
  platform: NodeJS.Platform
  shellPath: string | undefined
}): PtyOwnerBackend {
  if (args.platform !== 'win32') {
    return 'posix-pty'
  }
  return 'windows-conpty'
}
