import { isWslUncPath } from '../../../../../shared/file-access/wsl-paths'

export function getForkAgentLaunchPlatform(args: {
  repo: { connectionId?: string | null } | null | undefined
  worktreePath?: string | null
  projectRuntime?: unknown
}): NodeJS.Platform | undefined {
  if (args.repo?.connectionId || (args.worktreePath && isWslUncPath(args.worktreePath))) {
    return 'linux'
  }
  return undefined
}
