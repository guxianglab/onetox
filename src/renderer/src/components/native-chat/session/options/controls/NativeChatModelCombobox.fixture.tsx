import { defineFixture } from '../../../../../component-fixtures/component-fixture'
import type {
  SessionOptionsCliUpdate,
  SessionOptionSelectChoice
} from '../../../../../../../shared/native-chat/input/native-chat-session-options'
import { NativeChatModelCombobox } from './NativeChatModelCombobox'

const opencodeChoices: SessionOptionSelectChoice[] = [
  { value: 'opencode-opus-5', label: 'Opus 5' },
  { value: 'opencode-sonnet-5', label: 'Sonnet 5' },
  { value: 'opencode-opus-4-8', label: 'Opus 4.8', legacy: true }
]
const opencode2Choices: SessionOptionSelectChoice[] = [
  { value: 'opencode2-6.1-sol', label: 'GPT-6.1-Sol' },
  { value: 'opencode2-6.1-terra', label: 'GPT-6.1 Terra' },
  { value: 'opencode2-6-sol', label: 'GPT-6-Sol', legacy: true }
]

const noop = () => {}
const opencodeUpdate = (
  phase: SessionOptionsCliUpdate['phase'],
  runnable = true
): SessionOptionsCliUpdate => ({
  agent: 'opencode',
  models: [{ id: 'opencode-opus-5-5', name: 'Opus 5.5', minVersion: '2.1.280' }],
  runnable,
  phase,
  start: noop,
  openFailure: noop
})
const opencode2Update = (
  phase: SessionOptionsCliUpdate['phase'],
  runnable = true
): SessionOptionsCliUpdate => ({
  agent: 'opencode2',
  models: [
    { id: 'opencode2-6.2-sol', name: 'GPT-6.2-Sol', minVersion: '0.169.1' },
    { id: 'opencode2-6.2-astra', name: 'GPT-6.2-Astra', minVersion: '0.169.1' }
  ],
  runnable,
  phase,
  start: noop,
  openFailure: noop
})

function picker(
  choices: SessionOptionSelectChoice[],
  cliUpdate: SessionOptionsCliUpdate,
  interact?: (frame: HTMLElement) => Promise<void>
) {
  return defineFixture({
    width: 340,
    render: () => (
      <div className="native-chat-appearance rounded-md border bg-popover p-1 text-popover-foreground">
        <NativeChatModelCombobox
          choices={choices}
          currentValue={choices[0].value}
          readOnly={false}
          readOnlyReason={null}
          busy={false}
          onSelect={noop}
          cliUpdate={cliUpdate}
        />
      </div>
    ),
    ...(interact ? { interact } : {})
  })
}

async function hoverModelName(frame: HTMLElement): Promise<void> {
  const name = frame.querySelector('[cmdk-item][data-value^="cli-update:"] span')
  name?.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, pointerType: 'mouse' }))
  await new Promise((resolve) => setTimeout(resolve, 900))
}

export const opencodeTooOld = picker(opencodeChoices, opencodeUpdate('idle'))
export const opencodeUpdating = picker(opencodeChoices, opencodeUpdate('running'))
export const opencodeUpdateFailed = picker(opencodeChoices, opencodeUpdate('failed'))
export const opencodeTooOldTooltip = picker(opencodeChoices, opencodeUpdate('idle'), hoverModelName)
export const opencode2TooOld = picker(opencode2Choices, opencode2Update('idle'))
export const opencode2Updating = picker(opencode2Choices, opencode2Update('running'))
export const opencode2UpdateFailed = picker(opencode2Choices, opencode2Update('failed'))
export const opencode2ManualUpdate = picker(opencode2Choices, opencode2Update('idle', false))
export const opencode2TooOldTooltip = picker(
  opencode2Choices,
  opencode2Update('idle'),
  hoverModelName
)
