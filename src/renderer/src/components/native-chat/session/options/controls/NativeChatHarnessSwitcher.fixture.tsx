import { defineFixture } from '../../../../../component-fixtures/component-fixture'
import type { AgentPickerEntry } from '../../../../../../../shared/agent-launch/picker/agent-launch-picker'
import type {
  SessionOptionDescriptor,
  SessionOptionsSurface
} from '../../../../../../../shared/native-chat/input/native-chat-session-options'
import { NativeChatSessionOptionPickers } from './NativeChatSessionOptionPickers'
import type { NativeChatHarnessSwitchControl } from '../structured/use-native-chat-harness-switch'

const noopSwitch = async (): Promise<boolean> => true

function makeEntry(
  agent: AgentPickerEntry['agent'],
  label: string,
  models: { id: string; name: string }[],
  defaultModel: string
): AgentPickerEntry {
  return {
    agent,
    label,
    rows: [],
    surfaces: ['chat'],
    defaultSurface: 'chat',
    terminal: {},
    structured: { model: defaultModel },
    catalog: {
      origin: 'probe',
      fetchedAt: 1,
      models: models.map((model) => ({
        id: model.id,
        label: model.name,
        isDefault: model.id === defaultModel,
        efforts: [
          { value: 'low', label: 'Low' },
          { value: 'medium', label: 'Medium' },
          { value: 'high', label: 'High' },
          { value: 'xhigh', label: 'XHigh' }
        ]
      }))
    },
    catalogRead: 'settled'
  }
}

const sampleEntries: AgentPickerEntry[] = [
  makeEntry(
    'opencode',
    'OpenCode',
    [
      { id: 'opencode-sonnet-4-6', name: 'Sonnet 4.6' },
      { id: 'opencode-opus-4-6', name: 'Opus 4.6' },
      { id: 'opencode-haiku-4-5', name: 'Haiku 4.5' }
    ],
    'opencode-sonnet-4-6'
  ),
  makeEntry(
    'opencode2',
    'OpenCode 2',
    [
      { id: 'opencode2-sol', name: 'Sol 6.2' },
      { id: 'opencode2-terra', name: 'Terra 6.1' }
    ],
    'opencode2-sol'
  ),
  makeEntry('dsh', 'DeepSeek Harness', [{ id: 'dsh-default', name: 'Default' }], 'dsh-default')
]

const opencodeSnapshot: SessionOptionDescriptor[] = [
  {
    id: 'model',
    category: 'model',
    label: 'Model',
    transport: 'agent-session',
    settable: true,
    valueSource: 'reported',
    kind: {
      type: 'select',
      currentValue: 'opencode-sonnet-4-6',
      choices: [
        { value: 'opencode-sonnet-4-6', label: 'Sonnet 4.6', shortLabel: 'Sonnet' },
        { value: 'opencode-opus-4-6', label: 'Opus 4.6', shortLabel: 'Opus' },
        { value: 'opencode-haiku-4-5', label: 'Haiku 4.5', shortLabel: 'Haiku' }
      ]
    }
  },
  {
    id: 'effort',
    category: 'thought_level',
    label: 'Effort',
    transport: 'agent-session',
    settable: true,
    valueSource: 'reported',
    kind: {
      type: 'select',
      currentValue: 'low',
      choices: [
        { value: 'default', label: 'Default' },
        { value: 'low', label: 'Low' },
        { value: 'medium', label: 'Medium', shortLabel: 'Med' },
        { value: 'high', label: 'High' },
        { value: 'xhigh', label: 'XHigh' },
        { value: 'max', label: 'Max' }
      ]
    }
  }
]

const noopOption = async () => ({ ok: true as const, snapshot: opencodeSnapshot })

const surface: SessionOptionsSurface = {
  getSnapshot: () => opencodeSnapshot,
  subscribe: () => () => {},
  setOption: noopOption,
  invokeAction: noopOption
}

function SwitcherFrame({
  harnessSwitch
}: {
  harnessSwitch: NativeChatHarnessSwitchControl
}): React.JSX.Element {
  return (
    <div className="native-chat-appearance flex min-h-[340px] flex-col justify-end bg-chat-pane p-4">
      <div className="flex items-center justify-end rounded-xl border border-chat-composer-border bg-chat-composer-surface px-2.5 py-2 shadow-xs">
        <NativeChatSessionOptionPickers
          surface={surface}
          snapshot={opencodeSnapshot}
          isWorking={Boolean(harnessSwitch.pendingSwitch)}
          harnessSwitch={harnessSwitch}
          defaultOpen
        />
      </div>
    </div>
  )
}

export const open = defineFixture({
  width: 460,
  render: () => (
    <SwitcherFrame
      harnessSwitch={{
        activeAgent: 'opencode',
        pendingSwitch: null,
        selectedAgent: 'opencode',
        switching: false,
        entries: sampleEntries,
        switchTo: noopSwitch
      }}
    />
  )
})

export const pendingNextTurn = defineFixture({
  width: 460,
  render: () => (
    <SwitcherFrame
      harnessSwitch={{
        activeAgent: 'opencode',
        pendingSwitch: { agent: 'opencode2', model: 'opencode2-sol', effort: 'high' },
        pickedTargetSelection: {
          agent: 'opencode2',
          options: { model: 'opencode2-sol', effort: 'high' }
        },
        selectedAgent: 'opencode2',
        switching: false,
        entries: sampleEntries,
        switchTo: noopSwitch
      }}
    />
  )
})
