import { rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { TuiAgent } from '../../../../../shared/agent-launch/catalog/tui-agent'
import {
  createBoundRun,
  createDatabase,
  createRuntime,
  insertDirectRunMessage,
  isMailboxPointer,
  pointerCount,
  PTY_ID,
  temporaryDirectories,
  TERMINAL_HANDLE
} from './orchestration-mailbox-notification-test-harness'

const host = vi.hoisted((): { platform: NodeJS.Platform } => ({ platform: 'darwin' }))

vi.mock('../../../terminal/input/pty-write-host-platform', () => ({
  resolvePtyWriteHostPlatform: () => host.platform
}))
vi.mock('electron', () => ({
  app: { getPath: vi.fn(() => tmpdir()), isPackaged: false },
  BrowserWindow: { fromId: vi.fn(() => null) },
  ipcMain: { on: vi.fn(), removeListener: vi.fn() },
  webContents: { fromId: vi.fn(() => null) }
}))

afterEach(() => {
  host.platform = 'darwin'
  vi.clearAllTimers()
  vi.useRealTimers()
  vi.restoreAllMocks()
  for (const directory of temporaryDirectories.splice(0)) {
    rmSync(directory, { recursive: true, force: true })
  }
})

type ComposerAgent = Extract<TuiAgent, 'opencode'>

function paintAgentComposer(text = ''): string {
  const body = text ? `┃ ${text}` : '┃ '
  return `\x1b[H\x1b[2J\x1b]0;opencode ready\x07\x1b[20;1H┃ \r\n${body}\r\n┃ \r\n┃ Build · model\x1b[21;${body.length + 1}H`
}

function foregroundProcessFor(agent: ComposerAgent): string {
  return agent
}

function enterCount(write: ReturnType<typeof vi.fn>): number {
  return write.mock.calls.filter(([, payload]) => payload === '\r').length
}

function stagedPointerText(write: ReturnType<typeof vi.fn>): string {
  const call = write.mock.calls.find(([, payload]) => isMailboxPointer(payload))
  return String(call?.[1] ?? '').trim()
}

describe('Mailbox pointer initial-Enter typing race', () => {
  it('skips Enter at 500 ms when the user starts typing at 150 ms and delivers once the composer clears across all supported agents', async () => {
    for (const agent of ['opencode'] as const) {
      vi.useFakeTimers()
      const db = createDatabase(`orca-pointer-typing-race-${agent}-`)
      const { runtime, write } = await createRuntime(db, {
        launchAgent: agent,
        foregroundProcess: foregroundProcessFor(agent),
        size: { cols: 240, rows: 40 }
      })
      try {
        await runtime.listTerminals()
        let seq = 1
        write.mockImplementation((_ptyId: string, data: string) => {
          if (isMailboxPointer(data)) {
            runtime.onPtyData(PTY_ID, paintAgentComposer(data.trim()), ++seq)
          } else if (data === '\r') {
            runtime.onPtyData(PTY_ID, paintAgentComposer(''), ++seq)
          }
          return true
        })

        runtime.onPtyData(PTY_ID, paintAgentComposer(), seq)
        await runtime.serializeMainTerminalBuffer(PTY_ID)
        await vi.advanceTimersByTimeAsync(4_000)

        const run = createBoundRun(db, `Typing race ${agent}`)
        const message = insertDirectRunMessage(db, run.id, 'Incoming update')
        runtime.deliverPendingMessagesForHandle(TERMINAL_HANDLE)

        // Pointer is staged immediately into the empty composer; Enter is scheduled 500 ms later.
        await vi.advanceTimersByTimeAsync(150)
        expect(pointerCount(write)).toBe(1)
        expect(enterCount(write)).toBe(0)
        const staged = stagedPointerText(write)

        // User starts typing at t = 150 ms before Enter fires.
        const userText = 'hold on checking logs'
        runtime.terminalRunFacts.recordInput(PTY_ID, 'driving', userText)
        runtime.onPtyData(PTY_ID, paintAgentComposer(`${staged} ${userText}`), ++seq)
        await runtime.serializeMainTerminalBuffer(PTY_ID)

        // At t = 500 ms (and t = 600 ms), Enter must NOT fire on the user's text.
        await vi.advanceTimersByTimeAsync(450)
        expect(pointerCount(write)).toBe(1)
        expect(enterCount(write)).toBe(0)

        // Even after active typing expires and rechecks run, the modified composer stays unsubmitted
        // and no duplicate pointer is typed over it.
        await vi.advanceTimersByTimeAsync(10_000)
        expect(pointerCount(write)).toBe(1)
        expect(enterCount(write)).toBe(0)
        expect(db.getMessageById(message.id)).toMatchObject({
          delivered_at: null,
          pointer_enter_pending: 0
        })
        expect(runtime.readTerminalMailHold(`run:${run.id}`)).toEqual({ kind: 'draft' })

        // Once the user clears or submits their prompt, unread mail stages fresh and submits cleanly.
        runtime.onPtyData(PTY_ID, paintAgentComposer(''), ++seq)
        await runtime.serializeMainTerminalBuffer(PTY_ID)
        await vi.advanceTimersByTimeAsync(6_000)

        expect(pointerCount(write)).toBe(2)
        expect(enterCount(write)).toBe(1)
        expect(db.getMessageById(message.id)?.delivered_at).toEqual(expect.any(String))
      } finally {
        db.close()
        vi.clearAllTimers()
        vi.useRealTimers()
      }
    }
  })

  it('keeps instant 500 ms Enter when nobody types (including mouse pointer reports)', async () => {
    vi.useFakeTimers()
    const db = createDatabase('orca-pointer-no-typing-fast-path-')
    const { runtime, write } = await createRuntime(db, {
      launchAgent: 'opencode',
      foregroundProcess: 'opencode',
      size: { cols: 240, rows: 40 }
    })
    try {
      await runtime.listTerminals()
      let seq = 1
      runtime.onPtyData(PTY_ID, paintAgentComposer(), seq)
      await runtime.serializeMainTerminalBuffer(PTY_ID)
      await vi.advanceTimersByTimeAsync(4_000)

      const run = createBoundRun(db, 'No typing fast path')
      const message = insertDirectRunMessage(db, run.id, 'Immediate mail')
      runtime.deliverPendingMessagesForHandle(TERMINAL_HANDLE)
      // A local Windows pane now proves its shell alone, so delivery first defers for the
      // foreground probe and redelivers on a free tick; flush it so the notice is typed before
      // the Enter delay is measured (a 0 ms advance does not move the clock, and hosts without
      // the probe type synchronously as before).
      await vi.advanceTimersByTimeAsync(0)

      expect(pointerCount(write)).toBe(1)
      expect(enterCount(write)).toBe(0)

      // Mouse hover/scroll pointer reports must not delay or block Enter.
      await vi.advanceTimersByTimeAsync(150)
      runtime.terminalRunFacts.recordInput(PTY_ID, 'driving', '\x1b[<35;10;10M')

      await vi.advanceTimersByTimeAsync(340)
      expect(enterCount(write)).toBe(0)

      await vi.advanceTimersByTimeAsync(10)
      expect(pointerCount(write)).toBe(1)
      expect(enterCount(write)).toBe(1)

      await vi.advanceTimersByTimeAsync(2_000)
      expect(db.getMessageById(message.id)?.delivered_at).toEqual(expect.any(String))
    } finally {
      db.close()
    }
  })
})
