import { afterEach, describe, expect, it, vi } from 'vitest'
import { RuntimeClientError } from '../runtime/connection/types'
import { reportCliError } from './cli-error'

const invalidServeFlag = () =>
  new RuntimeClientError('invalid_argument', 'Unknown flag --port for command: serve')

const stderrLines = (spy: ReturnType<typeof vi.spyOn>): string[] =>
  spy.mock.calls.map((args) => args.join(' '))

describe('reportCliError', () => {
  const mocks: ReturnType<typeof vi.spyOn>[] = []

  const spyConsole = (): void => {
    mocks.push(
      vi.spyOn(console, 'log').mockImplementation(() => {}),
      vi.spyOn(console, 'error').mockImplementation(() => {})
    )
  }

  afterEach(() => {
    for (const mock of mocks) {
      mock.mockRestore()
    }
    mocks.length = 0
  })

  it('keeps serve failures off the readiness stdout and reports one stderr JSON line', () => {
    spyConsole()
    const [, errorSpy] = mocks
    reportCliError(invalidServeFlag(), true, {
      commandPath: ['serve'],
      stdoutReservedForReadiness: true
    })
    expect(errorSpy).toHaveBeenCalledTimes(1)
    const written = stderrLines(errorSpy).join('\n')
    const parsed: { ok: boolean; error: { code: string; message: string } } = JSON.parse(written)
    expect(parsed.ok).toBe(false)
    expect(parsed.error.code).toBe('invalid_argument')
    expect(parsed.error.message).toContain('--port')
    // One line only: readiness parsers split stdout, and stderr must stay as compact as that.
    expect(written.includes('\n')).toBe(false)
  })

  it('without the reservation, json failures still print the pretty response on stdout', () => {
    spyConsole()
    const [logSpy, errorSpy] = mocks
    reportCliError(invalidServeFlag(), true, { commandPath: ['serve'] })
    expect(errorSpy).not.toHaveBeenCalled()
    expect(logSpy).toHaveBeenCalledTimes(1)
    expect(String(logSpy.mock.calls[0][0]).startsWith('{\n')).toBe(true)
  })
})
