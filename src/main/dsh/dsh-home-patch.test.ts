import { describe, expect, it } from 'vitest'
import {
  applyManagedDshPatch,
  findManagedDshPatchRegion,
  readManagedDshHooksConfigPath,
  removeManagedDshPatch
} from './dsh-home-patch'

const HOOKS_PATH = '/home/dev/.onetox/agent-hooks/onetox-dsh-hooks.json'
// The original Orca install (and pre-isolation OneTox builds) wrote this spelling. OneTox never
// adopts, rewrites or removes it: the markers name the product, so each install owns its block.
const LEGACY_HOOKS_PATH = '/home/dev/.orca/agent-hooks/dsh-hooks.json'

function applyOrFail(text: string, hooksPath = HOOKS_PATH): string {
  const next = applyManagedDshPatch(text, hooksPath)
  if (next === null) {
    throw new Error('expected the patch file to be editable')
  }
  return next
}

const USER_ROWS = ['- id: llm-deepseek', '  config:', "    apiKeyEnv: 'MY_KEY'", ''].join('\n')

describe('applyManagedDshPatch', () => {
  it.each(['[{ id: llm-deepseek }]\n', '[\n  { id: a },\n  { id: b }\n]\n'])(
    'refuses to append after the non-empty flow sequence %j',
    (text) => {
      // YAML forbids appending block entries after a flow sequence.
      expect(applyManagedDshPatch(text, HOOKS_PATH)).toBeNull()
    }
  )
})

describe('removeManagedDshPatch', () => {
  it('leaves user rows alone and adds no [] when they remain', () => {
    const installed = applyOrFail(USER_ROWS)
    const { text } = removeManagedDshPatch(installed)
    expect(text.trimEnd()).toBe(USER_ROWS.trimEnd())
  })
})

describe('a managed region written by an install before the isolation', () => {
  // The old `orca-managed-dsh-hooks` spelling is the original Orca install's block (pre-isolation
  // OneTox blocks are indistinguishable from it). OneTox must never open, rewrite or remove it:
  // applying appends OneTox's own block instead, reads answer only from OneTox's block, and
  // removal strips only OneTox's block and leaves the legacy block byte-identical.
  const LEGACY_FILE = [
    '# >>> orca-managed-dsh-hooks (managed by Orca; do not edit) >>>',
    '- insert:',
    '    - id: orca-agent-hooks',
    `      name: 'dsh-hook-executor'`,
    '      config:',
    `        configPath: '${LEGACY_HOOKS_PATH}'`,
    '# <<< orca-managed-dsh-hooks <<<',
    ''
  ].join('\n')

  it('appends OneTox’s own block and leaves the legacy-marked region untouched', () => {
    const next = applyOrFail(LEGACY_FILE)
    expect(next.match(/orca-managed-dsh-hooks \(managed by/g)).toHaveLength(1)
    expect(next).toContain('(managed by OneTox; do not edit)')
    expect(next).toContain(LEGACY_HOOKS_PATH)
    expect(readManagedDshHooksConfigPath(next)).toBe(HOOKS_PATH)
  })

  it('never reads a config path from the legacy block and never strips it', () => {
    expect(readManagedDshHooksConfigPath(LEGACY_FILE)).toBeUndefined()
    const { text, changed } = removeManagedDshPatch(LEGACY_FILE)
    expect(changed).toBe(false)
    expect(text).toBe(LEGACY_FILE)
  })

  it('removal after applying strips only OneTox’s block', () => {
    const { text, changed } = removeManagedDshPatch(applyOrFail(LEGACY_FILE))
    expect(changed).toBe(true)
    expect(text).toBe(LEGACY_FILE)
    expect(text).not.toContain('onetox-managed-dsh-hooks')
  })
})

describe('findManagedDshPatchRegion', () => {
  const ORPHAN_START = '# >>> onetox-managed-dsh-hooks (managed by OneTox; do not edit) >>>'

  it('fails closed on a truncated region rather than guessing its extent', () => {
    // Guessing a missing end marker could delete subsequent user rows.
    const truncated = `${ORPHAN_START}\n${USER_ROWS}`
    expect(findManagedDshPatchRegion(truncated)).toBeNull()
    expect(removeManagedDshPatch(truncated).changed).toBe(false)
  })

  it('never pairs an orphan start with a later block’s end', () => {
    // An orphan start must not pair with a later block's end and swallow the intervening user rows.
    const truncated = `${ORPHAN_START}\n${USER_ROWS}`
    const installed = applyOrFail(truncated)
    expect(installed).toContain('apiKeyEnv')

    const region = findManagedDshPatchRegion(installed)
    expect(region).not.toBeNull()
    const covered = installed.split('\n').slice(region?.startLine ?? 0, (region?.endLine ?? 0) + 1)
    expect(covered.join('\n')).not.toContain('apiKeyEnv')

    expect(applyOrFail(installed)).toContain('apiKeyEnv')
    expect(removeManagedDshPatch(installed).text).toContain('apiKeyEnv')
  })
})
