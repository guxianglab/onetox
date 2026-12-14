import { defineFixture } from '../../component-fixtures/component-fixture'
import { LOCAL_EXECUTION_HOST_ID } from '../../../../shared/execution-host/execution-host'
import { BotComputerPicker } from './BotComputerPicker'
import type { BotCreateHost, BotCreateHostChoice } from './bot-create-hosts'

const server = (id: string, label: string, rest: Partial<BotCreateHost> = {}): BotCreateHost => ({
  hostId: `runtime:${id}`,
  label,
  environmentId: id,
  ...rest
})

const OWNER: BotCreateHost[] = [
  { hostId: LOCAL_EXECUTION_HOST_ID, label: 'Local Mac', platform: 'darwin' },
  server('g16', 'g16', { platform: 'win32', windows: true }),
  server('linux-box', 'linux-box', { platform: 'linux' }),
  server('linux-1', 'linux 1', { blocked: 'offline' }),
  server('m4', 'Work Mac', { blocked: 'offline' }),
  server('windows-2', 'windows 2', { platform: 'win32', windows: true, blocked: 'no-bots' }),
  server('lab', 'lab-pc', { platform: 'linux', blocked: 'no-bots' })
]

const MANY: BotCreateHost[] = [
  ...OWNER.slice(0, 3),
  server('ci', 'ci-runner', { platform: 'linux' }),
  server('gpu', 'gpu-box', { platform: 'linux' }),
  ...OWNER.slice(3)
]

function choice(hosts: BotCreateHost[]): BotCreateHostChoice {
  return {
    hosts,
    host: hosts[0],
    setHostId: () => {},
    defaultUnavailable: null,
    reset: () => {}
  }
}

const open = async (): Promise<void> => {
  document.querySelector<HTMLElement>('[role="combobox"]')?.click()
  await new Promise((resolve) => setTimeout(resolve, 300))
}

const picker = (hosts: BotCreateHost[]) => (
  <div className="h-[300px] p-2">
    <BotComputerPicker hostChoice={choice(hosts)} />
  </div>
)

/** Ready hosts first, followed by hosts that need reconnecting. */
export const owner = defineFixture({
  width: 420,
  render: () => picker(OWNER),
  interact: open
})

/** A longer, scrollable host list. */
export const many = defineFixture({
  width: 420,
  render: () => <div className="h-[380px] p-2">{picker(MANY)}</div>,
  interact: open
})

/** A narrow window: the OS truncates before the name; the fix never drops. */
export const narrow = defineFixture({
  width: 300,
  render: () => picker(OWNER),
  interact: open
})
