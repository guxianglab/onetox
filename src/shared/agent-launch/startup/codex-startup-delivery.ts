export type StartupCommandDelivery = 'fast' | 'shell-ready'

export function shouldUseShellReadyStartupDelivery(args: {
  command: string | null | undefined
  startupCommandDelivery?: StartupCommandDelivery
  shellPath?: string
}): boolean {
  return args.startupCommandDelivery === 'shell-ready'
}
