import { expect, it } from 'vitest'
import { botSignInWhereText } from './bot-sign-in-where'

const here = { hostLabel: null, onThisComputer: true }

it('names the host a bot is not signed in on', () => {
  expect(botSignInWhereText({ ...here, agent: 'Claude', hostLabel: 'Ubuntu (WSL)' })).toBe(
    'Claude isn’t signed in on Ubuntu (WSL).'
  )
})

it('says this computer when the bot computer has no name', () => {
  expect(botSignInWhereText({ ...here, agent: 'Codex' })).toBe(
    'Codex isn’t signed in on this computer.'
  )
})

it('never says this computer for a server bot whose name is unknown', () => {
  expect(
    botSignInWhereText({
      ...here,
      agent: 'Claude',
      onThisComputer: false
    })
  ).toBe('Claude isn’t signed in on the computer running this bot.')
})
