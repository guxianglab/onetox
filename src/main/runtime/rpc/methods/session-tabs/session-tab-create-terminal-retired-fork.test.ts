// Review round 2: the retired chat-fork param was silently stripped by the non-strict schema,
// so a caller sending it got a plain terminal create instead of an error. The dispatcher's
// request parsing must refuse it before any handler can run.
import { describe, expect, it } from 'vitest'
import { parseRpcRequestParams } from '../../dispatch/dispatcher-request-parsing'
import { SESSION_TAB_CREATE_TERMINAL_METHOD } from './session-tab-create-terminal-method'

const meta = { runtimeId: 'runtime-test' }

function parseParams(params: unknown) {
  return parseRpcRequestParams(
    { id: 'request-1', authToken: 'test', method: 'session.tabs.createTerminal', params },
    SESSION_TAB_CREATE_TERMINAL_METHOD,
    meta
  )
}

describe('a retired sourceChatFork on session.tabs.createTerminal', () => {
  function parseRetiredForkError() {
    const result = parseParams({
      worktree: 'active',
      sourceChatFork: { sessionId: 'session-1' },
      clientMutationId: 'id-1'
    })
    const { error } = result
    if (!error || error.ok !== false) {
      throw new Error('expected the retired sourceChatFork to be refused at the parse gate')
    }
    return error.error
  }

  it('is refused with a param error naming the field', () => {
    const error = parseRetiredForkError()
    expect(error.code).toBe('invalid_argument')
    expect(error.message).toContain('sourceChatFork')
    expect(error.message).toContain('retired')
  })

  it('never reaches the create handler: the parse gate returns the error instead of params', () => {
    // The dispatcher invokes the handler only when parsing returned `{ value }`; an error
    // response here means no terminal was created.
    expect(parseRetiredForkError().code).toBe('invalid_argument')
  })

  it('still accepts the same create without the retired field', () => {
    const result = parseParams({
      worktree: 'active',
      clientMutationId: 'id-1'
    })
    expect(result.error).toBeUndefined()
    expect(result.value).toMatchObject({ worktree: 'active', clientMutationId: 'id-1' })
  })

  it('keeps stripping other unknown keys, so old callers with retired extras keep working', () => {
    const result = parseParams({
      worktree: 'active',
      someOtherRetiredExtra: { keep: 'going' }
    })
    expect(result.error).toBeUndefined()
    expect(result.value).toEqual({ worktree: 'active' })
  })
})
