// @vitest-environment happy-dom
import { afterEach, expect, it, vi } from 'vitest'
import {
  NATIVE_CHAT_SIGN_IN_ENV_TIMEOUT_MS,
  readNativeChatSignInEnv
} from './native-chat-terminal-sign-in'

const callStructuredAgentSession = vi.hoisted(() => vi.fn())

vi.mock('@/runtime/native-chat/requests/structured-agent-session-call', () => ({
  callStructuredAgentSession
}))

afterEach(() => {
  vi.useRealTimers()
  callStructuredAgentSession.mockReset()
})

it('opens with the account home the host pins', async () => {
  callStructuredAgentSession.mockResolvedValue({ env: { OPENCODE_CONFIG_DIR: '/alt/home' } })

  await expect(
    readNativeChatSignInEnv({ kind: 'local' }, 'session-1', 'opencode')
  ).resolves.toEqual({ OPENCODE_CONFIG_DIR: '/alt/home' })
  expect(callStructuredAgentSession).toHaveBeenCalledWith(
    { kind: 'local' },
    'agentSession.signInEnv',
    { sessionId: 'session-1' }
  )
})

// The static login env (the retired Antigravity CLI's auto-update suppression) has no retained
// agent left in its table; its timeout fallback shape is the same "no env" the next case covers.
it('opens without an env when the read times out for an agent with no login env', async () => {
  vi.useFakeTimers()
  callStructuredAgentSession.mockReturnValue(new Promise(() => {}))

  const env = readNativeChatSignInEnv({ kind: 'local' }, 'session-1', 'kimi')
  await vi.advanceTimersByTimeAsync(NATIVE_CHAT_SIGN_IN_ENV_TIMEOUT_MS)

  await expect(env).resolves.toBeUndefined()
})
