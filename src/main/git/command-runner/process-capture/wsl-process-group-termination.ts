import type { ProcessTerminationBarrier } from '@orca/process-host/process-spec'

/**
 * The WSL guest process-group barrier is gone with WSL execution. The shape remains because the
 * capture runner still accepts a termination barrier; nothing constructs a real one anymore.
 */
export type WslProcessGroupTermination = ProcessTerminationBarrier & {
  wrapGuestArgs: (args: readonly string[]) => string[]
  stripControlOutput: (stderr: string) => string
}

export function createWslProcessGroupTermination(_distro: string): WslProcessGroupTermination {
  return {
    observeStderr: () => {},
    signal: async () => false,
    force: async () => false,
    wrapGuestArgs: (args) => [...args],
    stripControlOutput: (stderr) => stderr
  }
}
