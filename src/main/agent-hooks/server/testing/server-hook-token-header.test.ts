// The token gate reads either wire name: the OneTox rename renamed the header, and installs of
// earlier builds (the native Windows helper, older installed scripts) still send the old one.
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AgentHookServer } from '../agent-hook-server'
import { buildBody } from './server.test-fixtures'

vi.mock('../../../telemetry/client', () => ({ track: vi.fn() }))
vi.mock('../../../telemetry/cohort-classifier', () => ({ getCohortAtEmit: () => ({}) }))

const WORKING = buildBody({ hook_event_name: 'UserPromptSubmit', prompt: 'rename this branch' })

describe('the hook server token gate', () => {
  let root: string
  let server: AgentHookServer

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'orca-hook-token-'))
    server = new AgentHookServer()
  })

  afterEach(() => {
    server.stop()
    rmSync(root, { recursive: true, force: true })
  })

  const post = async (headerName: string, token: string | undefined): Promise<Response> => {
    const env = server.buildPtyEnv()
    return fetch(`http://127.0.0.1:${env.ORCA_AGENT_HOOK_PORT}/hook/dsh`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        // Fake-time advances must not expire a pooled socket before the next hook.
        Connection: 'close',
        ...(token === undefined ? {} : { [headerName]: token })
      },
      body: JSON.stringify(WORKING)
    })
  }

  it('takes a hook posted under the renamed header', async () => {
    await server.start({ env: 'production', userDataPath: join(root, 'orca') })
    expect(
      (await post('X-OneTox-Agent-Hook-Token', server.buildPtyEnv().ORCA_AGENT_HOOK_TOKEN)).status
    ).toBe(204)
  })

  it('takes a hook posted under the old header earlier installs still send', async () => {
    await server.start({ env: 'production', userDataPath: join(root, 'orca') })
    expect(
      (await post('X-Orca-Agent-Hook-Token', server.buildPtyEnv().ORCA_AGENT_HOOK_TOKEN)).status
    ).toBe(204)
  })

  it('still refuses a wrong token and a missing one under either name', async () => {
    await server.start({ env: 'production', userDataPath: join(root, 'orca') })
    expect((await post('X-OneTox-Agent-Hook-Token', 'not-the-token')).status).toBe(403)
    expect((await post('X-Orca-Agent-Hook-Token', undefined)).status).toBe(403)
  })
})
