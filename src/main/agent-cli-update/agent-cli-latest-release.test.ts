import { afterEach, describe, expect, it } from 'vitest'
import { npmMirrorRegistryEnv } from './agent-cli-latest-release'

const PUBLIC = 'https://registry.npmjs.org'
const MIRROR = 'https://npm.intranet.example/data'

// Windows children pick one alias of a variable case-insensitively, so every test here reads the
// resolved registry the way such a child would: by comparing key names case-insensitively.
const registryAliases = (env: Readonly<Record<string, string>>): [string, string][] =>
  Object.entries(env).filter(([key]) => key.toUpperCase() === 'NPM_CONFIG_REGISTRY')

afterEach(() => {
  delete process.env.ONETOX_NPM_REGISTRY_BASE_URL
})

describe('npmMirrorRegistryEnv', () => {
  it('replaces an inherited public registry under any spelling with the mirror on Windows', () => {
    process.env.ONETOX_NPM_REGISTRY_BASE_URL = `${MIRROR}/`
    for (const inherited of ['NPM_CONFIG_REGISTRY', 'npm_config_registry']) {
      const env = npmMirrorRegistryEnv({ [inherited]: PUBLIC }, 'win32')
      expect(registryAliases(env)).toEqual([['NPM_CONFIG_REGISTRY', MIRROR]])
    }
  })

  it('points an inherited registry at the mirror on other platforms', () => {
    process.env.ONETOX_NPM_REGISTRY_BASE_URL = `${MIRROR}/`
    expect(npmMirrorRegistryEnv({ NPM_CONFIG_REGISTRY: PUBLIC }, 'linux')).toEqual({
      NPM_CONFIG_REGISTRY: PUBLIC,
      npm_config_registry: MIRROR
    })
  })

  it('keeps the rest of the environment while overlaying the mirror', () => {
    process.env.ONETOX_NPM_REGISTRY_BASE_URL = MIRROR
    expect(npmMirrorRegistryEnv({ MIRROR_MARKER: 'kept' }, 'win32')).toEqual({
      MIRROR_MARKER: 'kept',
      NPM_CONFIG_REGISTRY: MIRROR
    })
  })

  it('passes the environment through untouched when no mirror is configured', () => {
    const base = { NPM_CONFIG_REGISTRY: PUBLIC, MIRROR_MARKER: 'kept' }
    expect(npmMirrorRegistryEnv(base, 'win32')).toEqual(base)
    expect(npmMirrorRegistryEnv(base, 'linux')).toEqual(base)
  })
})
