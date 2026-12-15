import { describe, expect, it } from 'vitest'
import { resolveRepoPathArgument } from './repo-path-arguments'

describe('resolveRepoPathArgument', () => {
  it('resolves a relative path against the cwd', () => {
    expect(resolveRepoPathArgument('shot.png', 'C:\\src\\app', false)).toBe(
      'C:\\src\\app\\shot.png'
    )
  })

  it('keeps an absolute Windows path verbatim', () => {
    expect(resolveRepoPathArgument('C:\\src\\app\\shot.png', 'C:\\src\\app', false)).toBe(
      'C:\\src\\app\\shot.png'
    )
  })
})
