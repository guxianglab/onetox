import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { acpLaunchSpecFor } from '../launch/acp-launch-registry'
import { acpModelCatalogInputStamp } from './acp-model-catalog-input-stamp'

describe('ACP model catalog stamp follows the files an agent lists models from', () => {
  let home: string

  beforeEach(async () => {
    home = await mkdtemp(join(tmpdir(), 'orca-acp-catalog-stamp-'))
  })

  afterEach(async () => {
    await rm(home, { recursive: true, force: true })
  })

  // Env as the account binding hands it to a listing: the agent's home variable is always set.
  const cases = [
    {
      name: 'opencode',
      agent: 'opencode',
      env: (): Record<string, string> => ({
        HOME: home,
        USERPROFILE: home,
        XDG_CONFIG_HOME: join(home, 'xdg')
      }),
      files: () => [
        join(home, 'xdg', 'opencode', 'config.json'),
        join(home, 'xdg', 'opencode', 'opencode.json'),
        join(home, 'xdg', 'opencode', 'opencode.jsonc'),
        join(home, '.opencode', 'opencode.json')
      ]
    },
    {
      name: 'dsh',
      agent: 'dsh',
      env: (): Record<string, string> => ({ HOME: home, DSH_HOME: join(home, '.dsh') }),
      files: () => [
        join(home, '.env'),
        ...['.env', 'settings.yaml'].map((name) => join(home, '.dsh', name))
      ]
    }
  ]

  it.each(cases)('$name', async ({ agent, env, files }) => {
    const spec = acpLaunchSpecFor(agent)
    if (!spec) {
      throw new Error(`no ${agent} spec`)
    }
    const stamp = () =>
      acpModelCatalogInputStamp(spec, {
        command: join(home, 'missing-cli'),
        prefixArgs: [],
        env: env(),
        homePath: home,
        workspace: join(home, 'project')
      })
    for (const file of files()) {
      await mkdir(dirname(file), { recursive: true })
      await writeFile(file, 'first\n')
      const before = await stamp()
      await writeFile(file, 'second\n')
      expect(await stamp(), file).not.toBe(before)
      // An identical rewrite, as an agent's own startup may do, keeps the listing.
      const settled = await stamp()
      await writeFile(file, 'second\n')
      expect(await stamp(), file).toBe(settled)
    }
  })
})
