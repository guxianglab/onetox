// The decision gate reads either wire name: the OneTox rename renamed the header, and installs of
// earlier builds still send the old spelling.
import { IncomingMessage, ServerResponse } from 'node:http'
import { Socket } from 'node:net'
import type { IncomingHttpHeaders } from 'node:http'
import { describe, expect, it } from 'vitest'
import {
  CLAUDE_PERMISSION_REQUEST_DECISION,
  ClaudePermissionHookHolds,
  type ClaudePermissionHold
} from './claude-permission-hook-hold'
import type { AgentHookEventPayload } from '../../../shared/agent-hook-listener/listener-event'
import { makePaneKey } from '../../../shared/workspace-layout/stable-pane-id'

const EVENT: AgentHookEventPayload = {
  paneKey: makePaneKey('tab-1', '11111111-1111-4111-8111-111111111111'),
  connectionId: null,
  payload: { state: 'working', prompt: 'permission' },
  hookEventName: 'PermissionRequest',
  providerPromptId: 'prompt-1'
}

const requestWithHeaders = (headers: IncomingHttpHeaders): IncomingMessage => {
  const message = new IncomingMessage(new Socket())
  message.headers = headers
  return message
}

describe('the Claude permission hold gate', () => {
  it.each(['x-onetox-hook-decision', 'x-orca-hook-decision'] as const)(
    'holds a PermissionRequest whose decision header arrives as %s',
    (headerName) => {
      const admitted: ClaudePermissionHold[] = []
      const hooks = new ClaudePermissionHookHolds()
      hooks.set({
        admit: (hold) => {
          admitted.push(hold)
          return true
        },
        observe: () => {}
      })
      const req = requestWithHeaders({ [headerName]: CLAUDE_PERMISSION_REQUEST_DECISION })
      expect(hooks.hold(req, new ServerResponse(req), EVENT), headerName).toBe(true)
      expect(admitted, headerName).toHaveLength(1)
      expect(admitted[0]?.promptId, headerName).toBe('prompt-1')
    }
  )

  it('lets a PermissionRequest pass when the decision marker is missing or another one', () => {
    const admitted: ClaudePermissionHold[] = []
    const hooks = new ClaudePermissionHookHolds()
    hooks.set({
      admit: (hold) => {
        admitted.push(hold)
        return true
      },
      observe: () => {}
    })
    const req = requestWithHeaders({ 'x-onetox-hook-decision': 'claude-pre-tool-use-v1' })
    expect(hooks.hold(req, new ServerResponse(req), EVENT)).toBe(false)
    expect(hooks.hold(requestWithHeaders({}), new ServerResponse(req), EVENT)).toBe(false)
    expect(admitted).toHaveLength(0)
  })
})
