import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { agentOwnMcpServerNames } from './agent-own-mcp-server-names'

const dirs: string[] = []
afterEach(() => {
  for (const dir of dirs.splice(0)) {
    rmSync(dir, { recursive: true, force: true })
  }
})

describe('the server names an agent already uses', () => {
  it('counts an entry OneTox can’t carry, so a same-named server from OneTox never merges into it', async () => {
    const home = mkdtempSync(join(tmpdir(), 'agent-names-'))
    dirs.push(home)
    const configDir = join(home, 'opencode-config')
    mkdirSync(configDir)
    // `enabled` is an OpenCode 1.x flag a 2.x file can still carry; OneTox doesn't import it, so the
    // entry stays in OpenCode — and its name still stops a same-named server from merging in.
    writeFileSync(
      join(configDir, 'opencode.json'),
      '{"mcp":{"servers":{"pg":{"type":"local","command":["pg-mcp"],"enabled":false}}}}'
    )
    expect(
      await agentOwnMcpServerNames(
        'opencode',
        { OPENCODE_CONFIG_DIR: configDir },
        join(home, 'repo')
      )
    ).toEqual(['pg'])
  })
})
