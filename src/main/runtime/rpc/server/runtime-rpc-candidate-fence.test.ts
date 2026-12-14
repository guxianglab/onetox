import '../dispatch/testing/unused-default-rpc-methods.test-fixture'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { OrcaRuntimeService } from '../../orca-runtime'
import { STATUS_METHODS } from '../methods/host-management/status'
import { readRuntimeMetadata } from './runtime-metadata'
import { OrcaRuntimeRpcServer } from './runtime-rpc'
import { createRuntimeTransportMetadata } from './runtime-rpc-socket-metadata'
import { sendRequest } from './runtime-rpc-test-harness'

describe('update candidate admission fence', () => {
  it('names no runtime and accepts no client until the cutover commits', async () => {
    const userDataPath = mkdtempSync(join(tmpdir(), 'orca-candidate-fence-'))
    const runtime = new OrcaRuntimeService()
    const server = new OrcaRuntimeRpcServer({
      runtime,
      methods: STATUS_METHODS,
      userDataPath,
      fenceUntilCommitted: true
    })
    await server.start()
    try {
      const local = createRuntimeTransportMetadata(
        userDataPath,
        process.pid,
        process.platform,
        runtime.getRuntimeId()
      ).endpoint
      // Fenced, so nothing was published: there is nothing to reclaim or to report reclaimed.
      expect(readRuntimeMetadata(userDataPath)).toBeNull()
      const warned = vi.spyOn(console, 'warn').mockImplementation(() => {})
      await server.checkRuntimeMetadataOwnership()
      expect(warned).not.toHaveBeenCalled()
      expect(readRuntimeMetadata(userDataPath)).toBeNull()
      warned.mockRestore()
      // An unauthenticated probe gets the same answer: even a rejection would carry the runtime id.
      for (const authToken of ['wrong', undefined]) {
        const fenced = await sendRequest(local, { id: 'probe', authToken, method: 'status.get' })
        expect(fenced).toMatchObject({
          id: 'probe',
          ok: false,
          error: { code: 'runtime_unavailable' },
          _meta: { runtimeId: '' }
        })
        expect(JSON.stringify(fenced)).not.toContain(runtime.getRuntimeId())
      }

      server.openCommittedAdmission()
      const metadata = readRuntimeMetadata(userDataPath)
      expect(metadata?.runtimeId).toBe(runtime.getRuntimeId())
      const served = await sendRequest(local, {
        id: 'after',
        authToken: metadata!.authToken,
        method: 'status.get'
      })
      expect(served).toMatchObject({ ok: true, _meta: { runtimeId: runtime.getRuntimeId() } })
    } finally {
      await server.stop()
      rmSync(userDataPath, { recursive: true, force: true })
    }
  })
})
