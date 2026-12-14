import { useState } from 'react'
import { Terminal } from 'lucide-react'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { defineFixture } from '../../component-fixtures/component-fixture'
import { AgentLaunchPicker } from './AgentLaunchPicker'
import { AgentLaunchPickerMenu } from './AgentLaunchPickerMenu'
import type { NewTabAgentMenuModel } from './launch-menu/new-tab-agent-menu-model'
import type {
  AgentPickerDraft,
  AgentPickerEntry
} from '../../../../shared/agent-launch/picker/agent-launch-picker'
import type { AgentSessionModelOption } from '../../../../shared/agent-session/options/model-catalog/agent-session-model-option'
import type { TuiAgent } from '../../../../shared/agent-launch/catalog/tui-agent'

const level = (value: string, label: string) => ({ value, label })
const DSH_EFFORTS = [
  level('low', 'Low'),
  level('medium', 'Medium'),
  level('high', 'High'),
  level('xhigh', 'Extra high'),
  level('max', 'Max')
]

function model(
  id: string,
  label: string,
  efforts: AgentSessionModelOption['efforts'],
  extra: Partial<AgentSessionModelOption> = {}
): AgentSessionModelOption {
  return { id, label, isDefault: false, efforts, defaultEffort: 'medium', ...extra }
}

function entry(
  agent: TuiAgent,
  label: string,
  surfaces: AgentPickerEntry['surfaces'],
  models: AgentSessionModelOption[] = []
): AgentPickerEntry {
  return {
    agent,
    label,
    rows: [
      surfaces.includes('terminal')
        ? { kind: 'cli', agent, ...(surfaces.includes('chat') ? { chat: true as const } : {}) }
        : { kind: 'chat-unavailable', agent, reason: 'not-installed' }
    ],
    surfaces,
    defaultSurface: 'terminal',
    terminal: {},
    structured: {},
    catalog: models.length
      ? { origin: 'probe', fetchedAt: 1, listingNamesConfiguredModel: true, models }
      : { origin: 'unknown' },
    catalogRead: 'settled'
  }
}

const dshModels = [
  model('deepseek-chat', 'DeepSeek Chat', DSH_EFFORTS, { isDefault: true }),
  model('deepseek-reasoner', 'DeepSeek Reasoner', DSH_EFFORTS)
]

const ENTRIES: AgentPickerEntry[] = [
  entry('opencode2', 'OpenCode 2', ['chat', 'terminal']),
  entry('opencode', 'OpenCode', []),
  entry('dsh', 'DeepSeek Harness', ['chat', 'terminal'], dshModels)
]

function menuModel(entries: AgentPickerEntry[]): NewTabAgentMenuModel {
  return {
    state: 'settled',
    rows: entries.flatMap((row) => row.rows),
    detection: {
      detectedIds: entries.map((row) => row.agent),
      isLoading: false,
      isRefreshing: false,
      detectionFailed: false,
      needsServerUpdate: false,
      refresh: async () => entries.map((row) => row.agent)
    }
  }
}

const MODEL = menuModel(ENTRIES)

// A listing that failed offers Retry; the owner key names the picker's live acquisition.
const FAILED_ENTRIES: AgentPickerEntry[] = [
  ENTRIES[0],
  {
    ...entry('opencode', 'OpenCode', ['chat', 'terminal']),
    catalogRead: 'failed',
    ownerKey: 'fixture'
  }
]

function HandOffField({ entries = ENTRIES }: { entries?: AgentPickerEntry[] }): React.JSX.Element {
  const [pick, setPick] = useState<{ agent: TuiAgent; draft?: AgentPickerDraft }>({
    agent: 'dsh',
    draft: {
      agent: 'dsh',
      surface: 'terminal',
      choices: { model: 'deepseek-chat', options: { effort: 'medium' } }
    }
  })
  return (
    <div className="min-h-[520px] bg-background p-4">
      <div className="w-[560px] space-y-1.5">
        <label className="text-xs font-medium">Agent</label>
        <AgentLaunchPicker
          model={entries === ENTRIES ? MODEL : menuModel(entries)}
          entries={entries}
          agent={pick.agent}
          value={pick.draft}
          cli={pick.draft?.surface !== 'chat'}
          onPick={(agent, draft) => setPick({ agent, draft })}
        />
      </div>
    </div>
  )
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 200))
const click = (selector: string) => document.querySelector<HTMLElement>(selector)?.click()
// The prompt composer is lazy; wait for it so the card has its full height.
const composerLoaded = async () => {
  for (
    let i = 0;
    i < 50 && !document.querySelector('[data-agent-launch-setup] [contenteditable]');
    i++
  ) {
    await settle()
  }
}
const openDropdown = async () => {
  const trigger = document.querySelector<HTMLElement>('[data-agent-launch-picker-trigger]')
  trigger?.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0 }))
  await settle()
}

export const dropdownDsh = defineFixture({
  width: 460,
  render: () => <HandOffField />,
  interact: openDropdown
})

export const dropdownNotInstalled = defineFixture({
  width: 460,
  render: () => <HandOffField />,
  interact: async () => {
    await openDropdown()
    click('[role="tab"][aria-label="OpenCode"]')
    await settle()
  }
})

export const dropdownModelsFailed = defineFixture({
  width: 460,
  render: () => <HandOffField entries={FAILED_ENTRIES} />,
  interact: async () => {
    await openDropdown()
    click('[role="tab"][aria-label="OpenCode"]')
    await settle()
  }
})

// Rows a live DSH chat reported, kept beside a shorter CLI listing; Refresh lists again.
const DSH_REFRESH_ENTRIES: AgentPickerEntry[] = [
  ENTRIES[0],
  {
    ...entry(
      'dsh',
      'DeepSeek Harness',
      ['chat', 'terminal'],
      [
        ['deepseek-chat', 'DeepSeek Chat'],
        ['deepseek-reasoner', 'DeepSeek Reasoner'],
        ['deepseek-lite', 'DeepSeek Lite']
      ].map(([id, label]) => model(id, label, DSH_EFFORTS))
    ),
    ownerKey: 'fixture'
  }
]

export const dropdownDshRefresh = defineFixture({
  width: 460,
  render: () => <HandOffField entries={DSH_REFRESH_ENTRIES} />,
  interact: async () => {
    await openDropdown()
    click('[role="tab"][aria-label="DeepSeek Harness"]')
    await settle()
  }
})

// Hand off from a conversation saved in a workspace sub-folder: no agent starts a chat there.
function chatInSubfolder(
  agent: TuiAgent,
  label: string,
  models: AgentSessionModelOption[]
): AgentPickerEntry {
  const base = entry(agent, label, ['terminal'], models)
  return { ...base, rows: [...base.rows, { kind: 'chat-unavailable', agent, reason: 'subfolder' }] }
}

export const dropdownChatInSubfolder = defineFixture({
  width: 460,
  render: () => (
    <HandOffField
      entries={[
        chatInSubfolder('dsh', 'DeepSeek Harness', dshModels),
        chatInSubfolder('opencode2', 'OpenCode 2', [])
      ]}
    />
  ),
  interact: openDropdown
})

export const dropdownSearch = defineFixture({
  width: 460,
  render: () => <HandOffField />,
  interact: async () => {
    await openDropdown()
    const input = document.querySelector<HTMLInputElement>('[cmdk-input]')
    if (input) {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(
        input,
        'reasoner'
      )
      input.dispatchEvent(new Event('input', { bubbles: true }))
    }
    await settle()
  }
})

export const dropdownWithBlankTerminal = defineFixture({
  width: 460,
  render: () => (
    <div className="min-h-[520px] bg-background p-4">
      <div className="w-[420px]">
        <AgentLaunchPicker
          model={MODEL}
          entries={ENTRIES}
          agent="dsh"
          emptyLabel="Blank Terminal"
          onSelectBlankTerminal={() => {}}
          onPick={() => {}}
        />
      </div>
    </div>
  ),
  interact: openDropdown
})

/** The form holds Blank Terminal: its rail tile is the selected tab. */
export const dropdownBlankTerminalCurrent = defineFixture({
  width: 460,
  render: () => (
    <div className="min-h-[200px] bg-background p-4">
      <div className="w-[420px]">
        <AgentLaunchPicker
          model={MODEL}
          entries={ENTRIES}
          agent={null}
          emptyLabel="Blank Terminal"
          onSelectBlankTerminal={() => {}}
          onPick={() => {}}
        />
      </div>
    </div>
  ),
  interact: openDropdown
})

/** The + menu: hovering an agent row opens the same card, without tabs, over the prompt and Launch. */
function NewTabMenu({ entries = ENTRIES }: { entries?: AgentPickerEntry[] }): React.JSX.Element {
  return (
    <div className="min-h-[520px] bg-background p-4">
      <DropdownMenu open modal={false}>
        <DropdownMenuTrigger className="sr-only">+</DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="w-64">
          <AgentLaunchPickerMenu
            model={entries === ENTRIES ? MODEL : menuModel(entries)}
            entries={entries}
            hideSearch
            runLaunch={() => true}
          />
          <div className="flex items-center gap-2 px-2 py-1.5 text-sm">
            <Terminal className="size-4" />
            Terminal
          </div>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  )
}

export const newTabSubmenu = defineFixture({
  width: 760,
  render: () => <NewTabMenu />,
  interact: async () => {
    click('[aria-label="Configure DeepSeek Harness"]')
    await settle()
  }
})

export const newTabSubmenuOpencode2 = defineFixture({
  width: 760,
  render: () => <NewTabMenu />,
  interact: async () => {
    click('[aria-label="Configure OpenCode 2"]')
    await settle()
  }
})

/** DeepSeek Harness's card at full height: models, effort, prompt and both Launch buttons. */
export const newTabSubmenuDsh = defineFixture({
  width: 760,
  render: () => <NewTabMenu entries={[...ENTRIES.slice(0, 2), DSH_REFRESH_ENTRIES[1]]} />,
  interact: async () => {
    click('[aria-label="Configure DeepSeek Harness"]')
    await composerLoaded()
  }
})

/** A short window caps the card: the model list gives up room, the Launch row keeps its padding. */
export const newTabSubmenuShortWindow = defineFixture({
  width: 760,
  render: () => <NewTabMenu entries={[...ENTRIES.slice(0, 2), DSH_REFRESH_ENTRIES[1]]} />,
  interact: async () => {
    click('[aria-label="Configure DeepSeek Harness"]')
    await composerLoaded()
    const card = document.querySelector<HTMLElement>('[data-slot="dropdown-menu-sub-content"]')
    card?.style.setProperty('max-height', '320px')
    await settle()
  }
})

/** No agent is ready, so the list holds the ones to install: OpenCode 2's chat offers to. */
export const newTabSetupChat = defineFixture({
  width: 320,
  render: () => (
    <NewTabMenu
      entries={[
        {
          ...entry('opencode2', 'OpenCode 2', ['chat']),
          rows: [{ kind: 'chat', agent: 'opencode2', setup: true }],
          defaultSurface: 'chat'
        }
      ]}
    />
  )
})

/** The Settings › Source control recipe column: a 220px trigger. */
export const dropdownSettingsRecipeDsh = defineFixture({
  width: 460,
  render: () => (
    <div className="min-h-[360px] bg-background p-4">
      <div className="w-[220px]">
        <AgentLaunchPicker
          model={MODEL}
          entries={ENTRIES}
          agent="dsh"
          value={{
            agent: 'dsh',
            surface: 'terminal',
            choices: { model: 'deepseek-chat', options: { effort: 'xhigh' } }
          }}
          onPick={() => {}}
        />
      </div>
    </div>
  ),
  interact: async () => {
    await openDropdown()
  }
})
