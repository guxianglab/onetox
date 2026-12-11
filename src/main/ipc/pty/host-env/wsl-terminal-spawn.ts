import { isWslShellName } from '../../../../shared/shell/launch/local-windows-terminal-runtime'

/** A local terminal that runs in WSL: a WSL shell. */
export function isWslTerminalSpawn(
  shellPath: string | undefined,
  _cwd: string | null | undefined
): boolean {
  return isWslShellName(shellPath)
}
