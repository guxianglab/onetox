import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { loadEnterpriseRuntimeOverrides } from './enterprise-runtime-config'

const tempDirs: string[] = []

async function createTempDir(): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), 'onetox-enterprise-config-'))
  tempDirs.push(dir)
  return dir
}

afterEach(async () => {
  await Promise.all(tempDirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })))
})

describe('loadEnterpriseRuntimeOverrides', () => {
  it('loads valid JSON overrides into unset ONETOX_* env vars without overwriting explicit values', async () => {
    const dir = await createTempDir()
    const configPath = join(dir, 'enterprise-config.json')
    await writeFile(
      configPath,
      JSON.stringify({
        appName: 'InternalADE',
        gatewayBaseUrl: 'https://llm.internal.example/v1',
        defaultModel: 'deepseek-v3',
        giteaApiBaseUrl: 'https://git.internal.example',
        internalPluginMarketplaceUrl: 'https://git.internal.example/plugins.git',
        updateFeedUrl: 'http://updates.internal.example/onetox/'
      })
    )

    const env: NodeJS.ProcessEnv = {
      ONETOX_EDITION: 'enterprise',
      ONETOX_GATEWAY_BASE_URL: 'https://explicit-override.example/v1'
    }
    const applied = await loadEnterpriseRuntimeOverrides({ configPath, env })
    expect(applied).toBe(true)
    expect(env.ONETOX_APP_NAME).toBe('InternalADE')
    expect(env.ONETOX_GATEWAY_BASE_URL).toBe('https://explicit-override.example/v1')
    expect(env.ONETOX_DEFAULT_MODEL).toBe('deepseek-v3')
    expect(env.ONETOX_GITEA_API_BASE_URL).toBe('https://git.internal.example')
    expect(env.ONETOX_INTERNAL_PLUGIN_MARKETPLACE_URL).toBe(
      'https://git.internal.example/plugins.git'
    )
    expect(env.ONETOX_UPDATE_FEED_URL).toBe('http://updates.internal.example/onetox/')
  })

  it('ignores missing config files and fails closed on malformed JSON', async () => {
    const dir = await createTempDir()
    const missingEnv: NodeJS.ProcessEnv = { ONETOX_EDITION: 'enterprise' }
    await expect(
      loadEnterpriseRuntimeOverrides({
        configPath: join(dir, 'missing.json'),
        env: missingEnv
      })
    ).resolves.toBe(false)

    const malformedPath = join(dir, 'malformed.json')
    await writeFile(malformedPath, '{not-json')
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
    try {
      const malformedEnv: NodeJS.ProcessEnv = { ONETOX_EDITION: 'enterprise' }
      await expect(
        loadEnterpriseRuntimeOverrides({
          configPath: malformedPath,
          env: malformedEnv
        })
      ).resolves.toBe(false)
      expect(warnSpy).toHaveBeenCalledTimes(1)
      expect(malformedEnv.ONETOX_GATEWAY_BASE_URL).toBeUndefined()
    } finally {
      warnSpy.mockRestore()
    }
  })
})
