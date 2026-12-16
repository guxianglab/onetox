import { isAbsolute } from 'node:path'
import { pathEnvRelativeTo } from '../../../shared/shell/command-resolution/node-cli-command-resolution'
import { resolveCliCommandAsync } from '../../../shared/shell/command-resolution/node-cli-command-async-resolution'
import { mergeCommandEnvironment } from '../../../shared/shell/launch/command-environment'
import {
  installedManagedAgentCommand,
  isManagedAgentCli,
  managedAgentCommand
} from '../../managed-agent-cli/managed-agent-cli-registry'
import type { LocalGenerationTarget } from '../source-control-text-generation-types'

/** The user's own resolved executable, else OneTox's installed copy; null keeps the planned command.
 *  `useCwdForNative` must match the spawn's flag: a spawn that ignores the workspace cwd resolves
 *  relative PATH entries from OneTox's cwd, never from checkout content. */
export async function managedGenerationBinary(
  agentId: string,
  plan: { binary: string; env?: Record<string, string> },
  target: LocalGenerationTarget,
  useCwdForNative = true,
  signal?: AbortSignal
): Promise<string | null> {
  if (!isManagedAgentCli(agentId) || !installedManagedAgentCommand(agentId)) {
    return null
  }
  const env = mergeCommandEnvironment(target.env, plan.env, process.platform) ?? process.env
  const own = await resolveCliCommandAsync(plan.binary, {
    pathEnv: pathEnvRelativeTo(env.PATH ?? env.Path, useCwdForNative ? target.cwd : process.cwd()),
    homePath: process.platform === 'win32' ? (env.USERPROFILE ?? env.HOME) : env.HOME,
    ...(signal ? { signal } : {})
  })
  // Keep the resolved executable so launch cannot look it up in a different home.
  return own !== null && isAbsolute(own) ? own : managedAgentCommand(agentId)
}
