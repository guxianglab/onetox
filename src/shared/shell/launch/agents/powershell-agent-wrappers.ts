import { getPowerShellEscapeNativeArgsFunction } from '../powershell-native-argument'

/** Orca's PowerShell startup wrappers, after the argument escaping they call. */
export function getPowerShellAgentWrappers(): string {
  return getPowerShellEscapeNativeArgsFunction()
}
