import { defineFixture } from '../../../component-fixtures/component-fixture'
import { McpServerAgentsGroup } from './McpServerAgentsGroup'

const server = {
  id: 'gitlab-0000000001',
  name: 'gitlab',
  detail: 'https://gitlab.example.com/api/v4/mcp',
  transport: 'http' as const,
  remote: false,
  signIn: { state: 'signed-in' as const, limited: false },
  agentsOff: [],
  workspaces: { later: true, on: [], off: [] },
  sharedProcess: false
}

/** The host's agent settings refuse OneTox's servers: the agent row says so (d10). */
export const blockedForAgent = defineFixture({
  width: 720,
  render: () => (
    <div className="settings-view-shell bg-background p-6">
      <McpServerAgentsGroup
        target={{ kind: 'local' }}
        server={server}
        agents={['opencode', 'opencode2', 'dsh']}
        agentProblems={{
          opencode: { kind: 'blocked', detail: 'Blocked by your organization’s agent settings' }
        }}
      />
    </div>
  )
})
