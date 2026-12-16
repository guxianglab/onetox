import {
  pathEnvRelativeTo,
  resolveCliCommand,
  withCliRuntimeOnPath
} from '../../../shared/shell/command-resolution/node-cli-command-resolution'
import { createProviderSpawnSpec } from '../../provider-process/provider-process-supervisor'
import { spawnProviderProcess } from '../../provider-process/provider-process-spawn'
import type {
  SourceControlAgentSpawnInput,
  SpawnedSourceControlAgentProcess
} from '../source-control-text-generation-types'

// Supervisor owns the agent group so parent quit/death still stops generation.
export function spawnSupervisedAgent(
  input: SourceControlAgentSpawnInput,
  spawnEnv: NodeJS.ProcessEnv
): SpawnedSourceControlAgentProcess {
  const cwd = input.useCwdForNative ? input.cwd : undefined
  // Match native chats' install discovery from the agent's cwd, not OneTox's.
  const binary = input.binary.includes('/')
    ? input.binary
    : (resolveCliCommand(input.binary, {
        pathEnv: pathEnvRelativeTo(spawnEnv.PATH, cwd ?? process.cwd()),
        homePath: spawnEnv.HOME
      }) ?? input.binary)
  const spec = createProviderSpawnSpec(
    { command: binary, args: input.args, ...(cwd !== undefined ? { cwd } : {}) },
    withCliRuntimeOnPath(binary, spawnEnv),
    process.platform,
    { lifetime: 'one-shot' }
  )
  const child = spawnProviderProcess(spec)
  return Object.assign(child, { supervised: spec.supervised })
}
