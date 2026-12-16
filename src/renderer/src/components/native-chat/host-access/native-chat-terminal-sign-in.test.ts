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

it('merges the account home the host pins over the agent login env', async () => {
  callStructuredAgentSession.mockResolvedValue({ env: { AGY_HOME: '/alt/home' } })

  await expect(
    readNativeChatSignInEnv({ kind: 'local' }, 'session-1', 'antigravity')
  ).resolves.toEqual({ AGY_CLI_DISABLE_AUTO_UPDATE: 'true', AGY_HOME: '/alt/home' })
  expect(callStructuredAgentSession).toHaveBeenCalledWith(
    { kind: 'local' },
    'agentSession.signInEnv',
    { sessionId: 'session-1' }
  )
})

it('opens with the static login env when the host does not answer in time', async () => {
  vi.useFakeTimers()
  callStructuredAgentSession.mockReturnValue(new Promise(() => {}))

  const env = readNativeChatSignInEnv({ kind: 'local' }, 'session-1', 'antigravity')
  await vi.advanceTimersByTimeAsync(NATIVE_CHAT_SIGN_IN_ENV_TIMEOUT_MS)

  await expect(env).resolves.toEqual({ AGY_CLI_DISABLE_AUTO_UPDATE: 'true' })
})

it('opens without an env when the read times out for an agent with no login env', async () => {
  vi.useFakeTimers()
  callStructuredAgentSession.mockReturnValue(new Promise(() => {}))

  const env = readNativeChatSignInEnv({ kind: 'local' }, 'session-1', 'kimi')
  await vi.advanceTimersByTimeAsync(NATIVE_CHAT_SIGN_IN_ENV_TIMEOUT_MS)

  await expect(env).resolves.toBeUndefined()
})
