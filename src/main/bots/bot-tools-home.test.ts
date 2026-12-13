import { describe, expect, expectTypeOf, it } from 'vitest'
import {
  hasBotToolsCli,
  type BotToolsCli,
  type BotToolsFolder,
  type BotToolsHome
} from './bot-tools-home'
import {
  hasBotToolsCli as hasBotToolsCliFromHost,
  type BotToolsCli as BotToolsCliFromHost,
  type BotToolsFolder as BotToolsFolderFromHost,
  type BotToolsHome as BotToolsHomeFromHost
} from './bot-tools-host'

describe('bot-tools-home', () => {
  it('keeps moved bindings identical to bot-tools-host re-exports', () => {
    expect(hasBotToolsCliFromHost).toBe(hasBotToolsCli)
    expectTypeOf<BotToolsFolderFromHost>().toEqualTypeOf<BotToolsFolder>()
    expectTypeOf<BotToolsCliFromHost>().toEqualTypeOf<BotToolsCli>()
    expectTypeOf<BotToolsHomeFromHost>().toEqualTypeOf<BotToolsHome>()
    expectTypeOf(hasBotToolsCliFromHost).toEqualTypeOf(hasBotToolsCli)
  })
})
