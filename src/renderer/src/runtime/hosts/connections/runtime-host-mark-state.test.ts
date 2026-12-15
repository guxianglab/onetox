import { describe, expect, it } from 'vitest'
import { runtimeHostMarkState } from './runtime-host-mark-state'

describe('runtime host mark state', () => {
  it('reads any answered or connecting state as connected', () => {
    expect(runtimeHostMarkState('connected')).toBe('connected')
    expect(runtimeHostMarkState('checking')).toBe('connected')
  })

  it('stays red only after a failed attempt or lost contact', () => {
    expect(runtimeHostMarkState('disconnected')).toBe('disconnected')
  })
})
