import { defineFixture } from '../../component-fixtures/component-fixture'
import type { TuiAgent } from '../../../../shared/agent-launch/catalog/tui-agent'
import { AgentSurfaceStep } from './AgentSurfaceStep'
import { AgentStep } from './AgentStep'
import { ChatModeTerminalTip } from './AgentStepSurfaceSections'

const detected = new Set<TuiAgent>(['opencode', 'opencode2', 'dsh'])
const chatAgents: TuiAgent[] = ['opencode', 'opencode2', 'dsh']

export const chooseChat = defineFixture({
  width: 1000,
  render: () => <AgentSurfaceStep agentSurface="chat" onSelect={() => {}} />
})

export const chooseWithoutChatAgents = defineFixture({
  width: 1000,
  render: () => <AgentSurfaceStep agentSurface="terminal" onSelect={() => {}} noChatAgentDetected />
})

export const chatAgentsPage = defineFixture({
  width: 1000,
  render: () => (
    <div className="flex h-[640px] flex-col">
      <AgentStep
        agentSurface="chat"
        selectedAgent="opencode"
        onSelect={() => {}}
        detectedSet={detected}
        isDetecting={false}
        chatAgents={chatAgents}
        chatDetected={['opencode', 'opencode2']}
      />
    </div>
  )
})

export const terminalAgentsPage = defineFixture({
  width: 1000,
  render: () => (
    <div className="flex h-[640px] flex-col">
      <AgentStep
        agentSurface="terminal"
        selectedAgent="dsh"
        onSelect={() => {}}
        detectedSet={detected}
        isDetecting={false}
        chatAgents={chatAgents}
        chatDetected={['opencode', 'opencode2']}
      />
    </div>
  )
})

export const setupGuideAgentsPage = defineFixture({
  width: 760,
  render: () => (
    <div className="flex h-[640px] flex-col">
      <AgentStep
        agentSurface="chat"
        onAgentSurfaceChange={() => {}}
        agentSurfaceSwitchable
        selectedAgent="opencode2"
        onSelect={() => {}}
        detectedSet={detected}
        isDetecting={false}
        chatAgents={chatAgents}
        chatDetected={['opencode', 'opencode2']}
      />
    </div>
  )
})

export const terminalTipDemo = defineFixture({
  width: 520,
  render: () => (
    <div className="pt-[300px]">
      <ChatModeTerminalTip />
    </div>
  ),
  interact: (frame) => {
    frame.querySelector('button')?.focus()
  }
})
