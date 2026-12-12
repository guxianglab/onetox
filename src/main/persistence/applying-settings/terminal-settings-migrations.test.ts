import { expect, it } from 'vitest'
import { stripRetiredGlobalSettings } from './terminal-settings-migrations'

it('drops the retired Antigravity switches and keeps other settings as saved', () => {
  const stored = {
    antigravityManagedAgyEnabled: false,
    antigravityUsageEnabled: false,
    experimentalTerminalAttention: true,
    experimentalRustTerminalHost: true
  }
  expect(stripRetiredGlobalSettings(stored)).toEqual({
    experimentalTerminalAttention: true,
    experimentalRustTerminalHost: true
  })
})

it('drops the retired first-bot card skip flag and keeps Enable bots as saved', () => {
  for (const botsEnabled of [true, false]) {
    const stored = { botsEnabled, botsOnboardingCardHidden: true }
    expect(stripRetiredGlobalSettings(stored)).toEqual({ botsEnabled })
  }
})
