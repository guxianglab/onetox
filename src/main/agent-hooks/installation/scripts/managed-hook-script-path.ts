import { homedir } from 'node:os'
import { join } from 'node:path'

// Parallel OneTox instances must share one user-wide script path, under OneTox's own home so an
// original Orca install's ~/.orca/agent-hooks is never shared, written or removed by OneTox.
export function getSharedManagedScriptPath(scriptFileName: string): string {
  return join(homedir(), '.onetox', 'agent-hooks', scriptFileName)
}
