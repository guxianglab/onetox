import { describe, expect, it } from 'vitest'
import { botLaunchWithPicks } from './bot-launch'

const modelPick = (value: string) => ({ modelId: value, optionId: 'model', value })

describe('botLaunchWithPicks', () => {
  it('drops the options the launch catalog does not offer the new model', () => {
    expect(
      botLaunchWithPicks('opencode', { model: 'x', options: { effort: 'medium' } }, [
        modelPick('y')
      ])
    ).toEqual({ model: 'y' })
  })

  it('drops an effort the agent only confirms at send', () => {
    expect(
      botLaunchWithPicks('dsh', { model: 'a', options: { effort: 'high' } }, [modelPick('b')])
    ).toEqual({ model: 'b' })
  })

  it('keeps an option pick made for the model the bot already runs', () => {
    expect(
      botLaunchWithPicks('dsh', { model: 'a', options: {} }, [
        { modelId: 'a', optionId: 'effort', value: 'high', adoptModelAsLaunchDefault: true }
      ])
    ).toEqual({ model: 'a', options: { effort: 'high' } })
  })
})
