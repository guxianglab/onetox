import { expect, it } from 'vitest'
import { botCreateDefaultUnavailableHint } from './bot-create-default-host'
import type { BotCreateHost } from './bot-create-hosts'

const host: BotCreateHost = { hostId: 'local', label: 'This computer' }

it('asks the owner to connect an offline default host', () => {
  expect(botCreateDefaultUnavailableHint({ ...host, blocked: 'offline' })).toBe(
    'Your default host This computer isn’t connected. Connect it to make the bot there.'
  )
})
