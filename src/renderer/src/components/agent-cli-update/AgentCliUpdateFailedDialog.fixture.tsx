import { defineFixture } from '../../component-fixtures/component-fixture'
import type { AgentCliUpdateHost } from '@/store/slices/runtime-host-updates/agent-cli-updates'
import type { PublicKnownRuntimeEnvironment } from '../../../../shared/remote-runtime/host-catalog/runtime-environments'
import AgentCliUpdateFailedDialog from './AgentCliUpdateFailedDialog'

const OUTPUT = [
  'Updating OpenCode via `npm install -g opencode-ai`...',
  'npm error code EACCES',
  'npm error syscall rename',
  'npm error path /usr/local/lib/node_modules/opencode-ai',
  'npm error errno -13',
  "npm error Error: EACCES: permission denied, rename '/usr/local/lib/node_modules/opencode-ai' -> '/usr/local/lib/node_modules/opencode-ai-x8Fq2'",
  'npm error The operation was rejected by your operating system.'
].join('\n')

const buildServer: PublicKnownRuntimeEnvironment = {
  id: 'server-1',
  name: 'Build server',
  createdAt: 1,
  updatedAt: 1,
  lastUsedAt: null,
  runtimeId: null,
  endpoints: [{ id: 'ws', kind: 'websocket', label: 'WebSocket', endpoint: 'ws://localhost:6768' }],
  preferredEndpointId: 'ws'
}

function failedOn(hostKey: string, command?: string) {
  const host: AgentCliUpdateHost = {
    updates: [
      {
        agent: 'opencode',
        installedVersion: '2.0.16',
        latestVersion: '2.4.1',
        command: 'opencode update',
        runnable: true
      }
    ],
    runs: {
      opencode: {
        phase: 'failed',
        output: OUTPUT,
        ...(command ? { command } : {}),
        finishedAt: Date.UTC(2026, 10, 18, 18, 42)
      }
    }
  }
  return defineFixture({
    width: 640,
    store: {
      runtimeEnvironments: [buildServer],
      agentCliUpdates: new Map([[hostKey, host]]),
      activeModal: 'agent-cli-update-failed',
      modalData: { hostKey, agent: 'opencode', tryAgain: () => {} }
    },
    render: () => <AgentCliUpdateFailedDialog />
  })
}

export const thisComputer = failedOn('', 'opencode update')
export const pairedServer = failedOn('server-1', 'opencode update')
export const nothingRan = failedOn('')
