import { isAbsolute } from 'node:path'
import { spawnProcess } from '@orca/process-host'
import {
  withCliRuntimeOnPath,
  resolveCliCommand
} from '../../../shared/shell/command-resolution/node-cli-command-resolution'
import { ORCA_AGENT_HOOKS_DISABLED_ENV } from '../../../shared/agent-hook-listener/transport/agent-hook-suppression-env'
import { AGENT_PANE_HOOK_ENV_KEYS } from '../../ipc/pty/host-env/spawn-env-keys'
import { processEnvWithoutAgentSession } from '../../../shared/agent-launch/startup/parent-agent-session-env'
import { spawnSupervisedAgent } from './source-control-supervised-agent-spawn'
import type {
  SourceControlAgentSpawnInput,
  SpawnedSourceControlAgentProcess,
  SpawnSourceControlAgent
} from '../source-control-text-generation-types'

const BACKGROUND_HOOK_ENV_KEYS = new Set<string>([
  ...AGENT_PANE_HOOK_ENV_KEYS,
  ORCA_AGENT_HOOKS_DISABLED_ENV
])

export const spawnSourceControlAgent: SpawnSourceControlAgent = (input) => {
  // Background agents cannot report hooks against the terminal that launched OneTox.
  const spawnEnv = { ...(input.env ?? processEnvWithoutAgentSession()) }
  for (const key of Object.keys(spawnEnv)) {
    if (BACKGROUND_HOOK_ENV_KEYS.has(process.platform === 'win32' ? key.toUpperCase() : key)) {
      delete spawnEnv[key]
    }
  }
  spawnEnv[ORCA_AGENT_HOOKS_DISABLED_ENV] = '1'
  const child =
    process.platform === 'win32'
      ? spawnWindowsAgent(input, spawnEnv)
      : spawnSupervisedAgent(input, spawnEnv)
  if (input.stdinMode === 'ignore') {
    child.stdin?.on?.('error', () => {})
    child.stdin?.end()
  }
  return child
}

function spawnWindowsAgent(
  input: SourceControlAgentSpawnInput,
  spawnEnv: NodeJS.ProcessEnv
): SpawnedSourceControlAgentProcess {
  // An absolute path is already resolved, so skip the sync PATH walk on the main thread.
  const resolvedBinary = isAbsolute(input.binary)
    ? input.binary
    : resolveCliCommand(input.binary, { pathEnv: spawnEnv.PATH ?? spawnEnv.Path ?? null })
  // #28768: let process-host resolve npm shims as node + script so multiline argv survives.
  return spawnProcess({
    program: resolvedBinary,
    args: input.args,
    env: withCliRuntimeOnPath(resolvedBinary, spawnEnv),
    ...(input.useCwdForNative ? { cwd: input.cwd } : {})
  })
}
