// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const mocks: {
  connectionId: string | null
  worktreePath: string
} = vi.hoisted(() => ({ connectionId: null, worktreePath: '' }))

vi.mock('sonner', () => ({
  toast: { error: vi.fn(), loading: vi.fn(), dismiss: vi.fn() }
}))
vi.mock('@/lib/workspace/ownership/connection-context', () => ({
  getConnectionId: () => mocks.connectionId
}))
vi.mock('@/runtime/files/imports/agent-file-staging', () => ({
  resolveAgentStagingWorktreePath: () => mocks.worktreePath,
  stageClientFilesForAgent: vi.fn()
}))

import { handleInternalTerminalFileDrop } from './terminal-drop-handler'
import {
  writeWorkspaceFileDragPaths,
  writeWorkspaceFileDragSource
} from '@/lib/files/drop/workspace-file-drag'

const WINDOWS_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)'
const MAC_UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)'

type DropCase = {
  name: string
  userAgent: string
  worktreePath: string
  connectionId: string | null
  executionHostId: 'local' | 'runtime:target-1' | 'runtime:env-1'
  dragged: string[]
  written: string
}

const cases: DropCase[] = [
  {
    name: 'keeps the Windows path for a native Windows shell',
    userAgent: WINDOWS_UA,
    worktreePath: 'C:\\repo',
    connectionId: null,
    executionHostId: 'local',
    dragged: ['C:\\repo\\src\\notes.txt'],
    written: 'C:\\repo\\src\\notes.txt '
  },
  {
    name: 'keeps a macOS path',
    userAgent: MAC_UA,
    worktreePath: '/Users/me/repo',
    connectionId: null,
    executionHostId: 'local',
    dragged: ['/Users/me/repo/notes.txt'],
    written: '/Users/me/repo/notes.txt '
  },
  {
    name: 'keeps a backslash in the file name of an SSH target',
    userAgent: WINDOWS_UA,
    worktreePath: '/home/me/repo',
    connectionId: 'conn-1',
    executionHostId: 'runtime:target-1',
    dragged: ['/home/me/repo/a\\b.txt'],
    written: "'/home/me/repo/a\\b.txt' "
  },
  {
    name: 'keeps a backslash in the file name of a runtime environment',
    userAgent: WINDOWS_UA,
    worktreePath: '/home/me/repo',
    connectionId: null,
    executionHostId: 'runtime:env-1',
    dragged: ['/home/me/repo/a\\b.txt'],
    written: "'/home/me/repo/a\\b.txt' "
  }
]

function fakeDataTransfer() {
  const data = new Map<string, string>()
  const types: string[] = []
  return {
    types,
    setData(type: string, value: string) {
      data.set(type, value)
      this.types = [...data.keys()]
    },
    getData(type: string) {
      return data.get(type) ?? ''
    }
  }
}

async function dropOnTerminal(executionHostId: DropCase['executionHostId'], dragged: string[]) {
  const sent: string[] = []
  const container = document.createElement('div')
  const surface = document.createElement('div')
  container.appendChild(surface)
  document.body.appendChild(container)
  const pane = {
    id: 1,
    leafId: 'leaf-1',
    container,
    terminal: { focus: vi.fn() }
  }
  const transport = {
    getPtyId: () => 'pty-1',
    isConnected: () => true,
    getExecutionHostId: () => executionHostId,
    getRuntimeEnvironmentId: () => undefined,
    sendInput: (data: string) => sent.push(data) > 0,
    sendInputAccepted: (data: string) => sent.push(data) > 0,
    isHoldingInput: () => false
  }
  const dataTransfer = fakeDataTransfer()
  writeWorkspaceFileDragPaths(dataTransfer, dragged)
  writeWorkspaceFileDragSource(dataTransfer, {
    executionHostId,
    workspaceId: 'ws-1'
  })

  const fakes = {
    manager: { getPanes: () => [pane], getActivePane: () => pane },
    paneTransports: new Map([[pane.id, transport]]),
    worktreeId: 'wt-1',
    tabId: 'tab-1',
    cwd: undefined,
    dataTransfer,
    dropTarget: surface,
    paneLeafId: 'leaf-1'
  }
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the handler only reads panes and transports through the members faked above.
  const args = fakes as never
  const result = await handleInternalTerminalFileDrop(args)
  return { result, written: sent.join('') }
}

describe('handleInternalTerminalFileDrop target paths', () => {
  beforeEach(() => {
    document.body.replaceChildren()
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it.each(cases)(
    '$name',
    async ({ userAgent, worktreePath, connectionId, executionHostId, dragged, written }) => {
      vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(userAgent)
      mocks.worktreePath = worktreePath
      mocks.connectionId = connectionId

      const drop = await dropOnTerminal(executionHostId, dragged)

      expect(drop.result.status).toBe('pasted')
      expect(drop.written).toBe(written)
    }
  )
})
