import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { detectRepoLocalMetadata } from './repo-icon-autodetect'

describe('detectRepoLocalMetadata', () => {
  let repoPath: string

  beforeEach(() => {
    repoPath = mkdtempSync(join(tmpdir(), 'repo-icon-autodetect-'))
  })

  afterEach(() => {
    rmSync(repoPath, { recursive: true, force: true })
  })

  it('no longer picks a homepage favicon; the repository icon stays on the offline set', async () => {
    writeFileSync(
      join(repoPath, 'package.json'),
      `\uFEFF${JSON.stringify({ name: 'demo', homepage: 'https://demo.example' })}`
    )

    const { repoIcon } = await detectRepoLocalMetadata({
      repoPath,
      kind: 'folder',
      executionHostId: 'local'
    })

    // Enterprise hard-slim build: no Google S2 favicon fetch — whatever local mark is chosen,
    // it is never a remote image.
    const isRemoteImage =
      repoIcon !== null &&
      repoIcon !== undefined &&
      repoIcon.type === 'image' &&
      repoIcon.source !== 'upload' &&
      repoIcon.source !== 'file'
    expect(isRemoteImage).toBe(false)
  })
})
