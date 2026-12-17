// The hook wire headers carry either spelling: the OneTox rename renamed them, and installs of
// earlier builds still send the old names.
import { Buffer } from 'node:buffer'
import { describe, expect, it } from 'vitest'
import { mergeAgentHookRequestHeaders } from './hook-envelope'
import { makePaneKey } from '../workspace-layout/stable-pane-id'

const PANE = makePaneKey('tab-1', '11111111-1111-4111-8111-111111111111')
const PACKED_META = Buffer.from(
  [PANE, 'tab-1', 'launch-1', 'wt-1', 'production', '7'].join('\x1f'),
  'utf8'
).toString('base64')

describe.each(['x-onetox', 'x-orca'] as const)(
  'hook request headers rebuild the envelope under %s',
  (prefix) => {
    it('unpacks the packed Meta and the pane headers', () => {
      const merged = mergeAgentHookRequestHeaders(
        { state: 'working' },
        {
          [`${prefix}-agent-hook-meta-encoding`]: 'base64',
          [`${prefix}-agent-hook-meta`]: PACKED_META,
          [`${prefix}-agent-process`]: 'pid-7',
          [`${prefix}-tmux-pane`]: 'tmux-0.2'
        }
      )
      expect(merged).toMatchObject({
        paneKey: PANE,
        tabId: 'tab-1',
        launchToken: 'launch-1',
        worktreeId: 'wt-1',
        env: 'production',
        version: '7',
        agentProcess: 'pid-7',
        tmuxPane: 'tmux-0.2',
        payload: { state: 'working' }
      })
    })
  }
)
