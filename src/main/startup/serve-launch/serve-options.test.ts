import { describe, expect, it } from 'vitest'

import { getServeOptions } from './serve-options'

describe('getServeOptions json', () => {
  it.each([
    [[], false],
    [['--json'], true],
    [['--json=true'], true],
    [['--json=false'], false],
    [['--serve-json'], true],
    [['--serve-json=false'], false],
    [['--json', '--json=false'], false],
    [['--json=false', '--serve-json'], true],
    [['--json='], true],
    [['--json=0'], true],
    [['--serve-json=yes'], true]
  ])('reads %j as json %s', (flags, json) => {
    expect(getServeOptions(['orca', '--serve', ...flags]).json).toBe(json)
  })
})

describe('getServeOptions retired network flags', () => {
  it.each([
    [['--port', '6768']],
    [['--bind', '0.0.0.0']],
    [['--no-pairing']],
    [['--allow-public']]
  ])('refuses %j with the honest network refusal', (flags) => {
    expect(() => getServeOptions(['orca', '--serve', ...flags])).toThrow(
      /network access isn't available in this build/i
    )
  })
})
