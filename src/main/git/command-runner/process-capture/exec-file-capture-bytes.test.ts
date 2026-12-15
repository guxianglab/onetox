import { describe, expect, it, vi } from 'vitest'
import type * as WorkerChildModule from '../../../worker-thread-child-process/worker-thread-child-process'
import { execFileCaptureToTermination } from './exec-file-capture'

// The process worker's entry is build output absent from src/; keep Windows launches on the direct spawn.
vi.mock(
  '../../../worker-thread-child-process/worker-thread-child-process',
  async (importOriginal) => ({
    ...(await importOriginal<typeof WorkerChildModule>()),
    canSpawnOnWorkerThread: () => false,
    whenSpawnWorkerReady: async () => false
  })
)
const stdout = Buffer.from([0, 255, 128, 10])
const stderr = Buffer.from([128, 255, 0, 10])
const writeBytes =
  'process.stdout.write(Buffer.from([0,255,128,10]));process.stderr.write(Buffer.from([128,255,0,10]));'

describe('termination-barrier binary output', () => {
  it('preserves arbitrary bytes on both streams', async () => {
    await expect(
      execFileCaptureToTermination(process.execPath, ['-e', writeBytes], {
        encoding: 'buffer',
        timeout: 2_000
      })
    ).resolves.toEqual({ stdout, stderr })
  })

  it('preserves bytes and the nonzero exit status on failure', async () => {
    await expect(
      execFileCaptureToTermination(process.execPath, ['-e', `${writeBytes}process.exitCode=7`], {
        encoding: 'buffer',
        timeout: 2_000
      })
    ).rejects.toMatchObject({ code: 7, stdout, stderr })
  })

  it('retains clipped raw bytes while rejecting overflow', async () => {
    await expect(
      execFileCaptureToTermination(process.execPath, ['-e', writeBytes], {
        encoding: 'buffer',
        maxBuffer: 3,
        timeout: 2_000
      })
    ).rejects.toMatchObject({
      code: 0,
      outputTruncated: true,
      stdout: stdout.subarray(0, 3),
      stderr: stderr.subarray(0, 3)
    })
  })
})
