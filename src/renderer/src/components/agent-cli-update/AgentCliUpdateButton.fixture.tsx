import { defineFixture } from '../../component-fixtures/component-fixture'
import type { AgentCliUpdateRun } from '@/store/slices/runtime-host-updates/agent-cli-updates'
import { AgentCliUpdateButton } from './AgentCliUpdateButton'

const opencode = {
  agent: 'opencode',
  installedVersion: '2.0.16',
  latestVersion: '2.4.1',
  command: 'opencode update',
  runnable: true
} as const

function button(run: AgentCliUpdateRun | null) {
  return defineFixture({
    width: 240,
    store: {
      agentCliUpdates: new Map([['', { updates: [opencode], runs: run ? { opencode: run } : {} }]])
    },
    render: () => (
      <div className="flex justify-end p-3">
        <AgentCliUpdateButton detectionTarget={{ kind: 'local' }} agent="opencode" />
      </div>
    )
  })
}

export const idle = button(null)
export const updating = button({ phase: 'running' })
export const failed = button({
  phase: 'failed',
  output: 'error',
  command: 'opencode update',
  finishedAt: Date.UTC(2026, 10, 18, 18, 42)
})
