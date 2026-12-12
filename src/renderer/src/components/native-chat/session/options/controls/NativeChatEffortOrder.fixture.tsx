import { useState } from 'react'
import { defineFixture } from '../../../../../component-fixtures/component-fixture'
import { NativeChatSessionOptionPickers } from './NativeChatSessionOptionPickers'
import { AgentLaunchPicker } from '../../../../agent/AgentLaunchPicker'
import { AgentChoiceControls } from '../../../../agent/launch-settings/AgentChoiceControls'
import type { SessionOptionDescriptor } from '../../../../../../../shared/native-chat/input/native-chat-session-options'
import type {
  AgentPickerDraft,
  AgentPickerEntry
} from '../../../../../../../shared/agent-launch/picker/agent-launch-picker'
import type { AgentDedicatedChoices } from '../../../../../../../shared/agent-launch/choices/agent-launch-choices'
import type { AgentSessionModelCatalogResult } from '../../../../../../../shared/agent-session/agent-session-wire'

// OPENCODE's ACP listing reports its levels highest-first; the fixtures feed that order as-is.
const OPENCODE_EFFORTS = [
  { value: 'xhigh', label: 'Extra High', description: 'Maximum reasoning for the hardest tasks.' },
  { value: 'high', label: 'High', description: 'Thorough reasoning and quality. Recommended.' },
  { value: 'medium', label: 'Medium', description: 'Strong quality with a faster turnaround.' },
  { value: 'low', label: 'Low', description: 'Fastest responses. Best for simple tasks.' }
]

const SNAPSHOT: SessionOptionDescriptor[] = [
  {
    id: 'model',
    label: 'Model',
    category: 'model',
    transport: 'agent-session',
    settable: true,
    valueSource: 'applied',
    kind: {
      type: 'select',
      currentValue: 'OPENCODE-4.7',
      choices: [
        { value: 'OPENCODE-4.7', label: 'OPENCODE 4.7' },
        { value: 'OPENCODE-4.6', label: 'OPENCODE 4.6' }
      ]
    }
  },
  {
    id: 'effort',
    label: 'Reasoning effort',
    category: 'thought_level',
    transport: 'agent-session',
    settable: true,
    valueSource: 'applied',
    kind: { type: 'select', currentValue: 'high', choices: OPENCODE_EFFORTS }
  }
]

const settle = () => new Promise((resolve) => setTimeout(resolve, 250))

export const OPENCODEComposerPicker = defineFixture({
  width: 420,
  render: () => (
    <div className="flex min-h-[360px] items-end bg-background p-4">
      <NativeChatSessionOptionPickers
        surface={{
          getSnapshot: () => SNAPSHOT,
          subscribe: () => () => {},
          setOption: async () => ({ snapshot: SNAPSHOT }),
          invokeAction: async () => ({ snapshot: SNAPSHOT })
        }}
        isWorking={false}
        snapshot={SNAPSHOT}
      />
    </div>
  ),
  interact: async () => {
    document
      .querySelector<HTMLElement>('button[aria-haspopup="dialog"]')
      ?.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0 }))
    document.querySelector<HTMLElement>('button[aria-haspopup="dialog"]')?.click()
    await settle()
  }
})

const OPENCODE_MODELS = [
  {
    id: 'OPENCODE-4.7',
    label: 'OPENCODE 4.7',
    isDefault: true,
    efforts: OPENCODE_EFFORTS,
    defaultEffort: 'high'
  }
]

const OPENCODE_ENTRY: AgentPickerEntry = {
  agent: 'opencode',
  label: 'opencode',
  rows: [{ kind: 'cli', agent: 'opencode', chat: true }],
  surfaces: ['chat', 'terminal'],
  defaultSurface: 'chat',
  terminal: {},
  structured: {},
  catalog: {
    origin: 'probe',
    fetchedAt: 1,
    listingNamesConfiguredModel: true,
    models: OPENCODE_MODELS
  },
  catalogRead: 'settled'
}

function OPENCODELaunchField(): React.JSX.Element {
  const [draft, setDraft] = useState<AgentPickerDraft>({
    agent: 'opencode',
    surface: 'chat',
    choices: { model: 'OPENCODE-4.7', options: { effort: 'high' } }
  })
  return (
    <div className="min-h-[420px] bg-background p-4">
      <div className="w-[420px]">
        <AgentLaunchPicker
          model={{
            state: 'settled',
            rows: OPENCODE_ENTRY.rows,
            detection: {
              detectedIds: ['opencode'],
              isLoading: false,
              isRefreshing: false,
              detectionFailed: false,
              needsServerUpdate: false,
              refresh: async () => ['opencode']
            }
          }}
          entries={[OPENCODE_ENTRY]}
          agent="opencode"
          value={draft}
          onPick={(_agent, next) => next && setDraft(next)}
        />
      </div>
    </div>
  )
}

const openLaunchPicker = async () => {
  document
    .querySelector<HTMLElement>('[data-agent-launch-picker-trigger]')
    ?.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0 }))
  await settle()
}

export const OPENCODELaunchPicker = defineFixture({
  width: 460,
  render: () => <OPENCODELaunchField />,
  interact: openLaunchPicker
})

const OPENCODE_LIVE: AgentSessionModelCatalogResult = {
  origin: 'probe',
  fetchedAt: 1,
  models: OPENCODE_MODELS
}

// A saved level the listing omits (Medium here) is appended to the menu.
const OPENCODE_LIVE_WITHOUT_MEDIUM: AgentSessionModelCatalogResult = {
  ...OPENCODE_LIVE,
  models: OPENCODE_MODELS.map((model) => ({
    ...model,
    efforts: model.efforts.filter((effort) => effort.value !== 'medium')
  }))
}

function OPENCODESettingsEffort(props: {
  initial: AgentDedicatedChoices
  live: AgentSessionModelCatalogResult
}): React.JSX.Element {
  const [value, setValue] = useState<AgentDedicatedChoices | undefined>(props.initial)
  return (
    <div className="min-h-[300px] w-[360px] bg-background p-4">
      <AgentChoiceControls
        agent="opencode"
        value={value}
        liveCatalog={props.live}
        layout="rows"
        onChange={setValue}
      />
    </div>
  )
}

const openLastMenu = async () => {
  const triggers = document.querySelectorAll<HTMLElement>(
    'button[role="combobox"], button[aria-haspopup]'
  )
  const trigger = [...triggers].at(-1)
  trigger?.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0 }))
  trigger?.click()
  await settle()
}

export const OPENCODESettingsEffortMenu = defineFixture({
  width: 400,
  render: () => <OPENCODESettingsEffort initial={{ model: 'OPENCODE-4.7' }} live={OPENCODE_LIVE} />,
  interact: openLastMenu
})

export const OPENCODESettingsSavedEffortMenu = defineFixture({
  width: 400,
  render: () => (
    <OPENCODESettingsEffort
      initial={{ options: { effort: 'medium' } }}
      live={OPENCODE_LIVE_WITHOUT_MEDIUM}
    />
  ),
  interact: openLastMenu
})
