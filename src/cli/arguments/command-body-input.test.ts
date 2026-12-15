import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Readable } from 'node:stream'
import { describe, expect, it } from 'vitest'

import { readTextOrFileFlag } from './command-body-input'

describe('readTextOrFileFlag --<flag>-file saved by a Windows editor', () => {
  it('drops the UTF-8 BOM so JSON flags like --values-file parse', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'orca-body-bom-'))
    try {
      const file = join(dir, 'rows.json')
      await writeFile(file, '\uFEFF[["Ada",42]]')

      const text = await readTextOrFileFlag(new Map([['values-file', file]]), dir, 'values', true)

      expect(text).toBe('[["Ada",42]]')
    } finally {
      await rm(dir, { recursive: true, force: true })
    }
  })

  it('decodes a UTF-16LE file, the Windows PowerShell 5.1 Out-File default', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'orca-body-bom-'))
    try {
      const file = join(dir, 'body.md')
      await writeFile(file, Buffer.from('fffee8553dd842de', 'hex'))

      const text = await readTextOrFileFlag(new Map([['body-file', file]]), dir, 'body', true)

      expect(text).toBe('嗨🙂')
    } finally {
      await rm(dir, { recursive: true, force: true })
    }
  })

  it('refuses a UTF-32 file instead of sending NULs between its letters', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'orca-body-bom-'))
    try {
      const file = join(dir, 'body.md')
      await writeFile(file, Buffer.from('fffe000041000000', 'hex'))

      await expect(
        readTextOrFileFlag(new Map([['body-file', file]]), dir, 'body', true)
      ).rejects.toMatchObject({
        code: 'invalid_argument',
        message: expect.stringContaining('UTF-32')
      })
    } finally {
      await rm(dir, { recursive: true, force: true })
    }
  })

  it('decodes UTF-16LE piped to --body-file -', async () => {
    const stdin = Object.getOwnPropertyDescriptor(process, 'stdin')!
    Object.defineProperty(process, 'stdin', {
      value: Readable.from([Buffer.from('fffee8553dd842de', 'hex')]),
      configurable: true
    })
    try {
      const text = await readTextOrFileFlag(new Map([['body-file', '-']]), tmpdir(), 'body', true)

      expect(text).toBe('嗨🙂')
    } finally {
      Object.defineProperty(process, 'stdin', stdin)
    }
  })
})
