import { SshHostNotServedError } from '../providers/ssh-host-not-served-error'
import { detectCommandsInInstallDirs } from '../../shared/agent-launch/installation/local-agent-install-dir-detection'
import { findCommandsOnLocalPath } from '../ipc/command-path/command-path-resolver'
import { buildLocalPreflightEnv } from '../ipc/preflight/preflight-local-env'
import { hasPathSeparatorToken } from '../../shared/agent-launch/installation/managed-agent-command-token'

export async function detectAgentCommandsOnHost(
  commands: readonly string[],
  options: { connectionId?: string | null } = {}
): Promise<Set<string>> {
  if (options.connectionId) {
    throw new SshHostNotServedError(options.connectionId)
  }
  // Bounded directory scans avoid repeated probes for missing commands (#34636).
  const onPathCommands = await findCommandsOnLocalPath(commands, {
    env: buildLocalPreflightEnv()
  })
  // A path was already checked directly; the install-dir fallback would count any absolute path as found.
  const missedCommands = commands.filter(
    (cmd) => !onPathCommands.has(cmd) && !hasPathSeparatorToken(cmd)
  )
  // The batch includes the fallback's PATH normalization and Windows executable names.
  const installDirCommands = await detectCommandsInInstallDirs(
    missedCommands,
    buildLocalPreflightEnv()?.PATH,
    { skipPathSearch: true }
  )
  return new Set(
    commands.filter((cmd) => onPathCommands.has(cmd) || installDirCommands.has(cmd))
  )
}
