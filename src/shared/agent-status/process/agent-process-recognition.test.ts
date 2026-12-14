import { expect, it } from 'vitest'
import { recognizeAgentProcessFromCommandLine } from './agent-process-recognition'

// Process tables flatten argv, so inline source and script arguments appear as bare tokens.
it.each([
  ['sh -c cd /work/codex && make', null],
  ['node server.js --root /Users/me/src/claude', null]
])('reads only the interpreter entrypoint of %s', (commandLine, agent) => {
  expect(recognizeAgentProcessFromCommandLine(commandLine)?.agent ?? null).toBe(agent)
})

// Headless flags belong to the agent's own argv, never to the interpreter options before its entrypoint.
// claude/codex/kimi/hermes/qoder/zcode/minimax one-shot cases retired with their agents: the kept
// recognition table no longer answers for them, so those command lines read as null for a different
// reason than the headless filter this group verifies.
it.each([
  ['sh /usr/local/bin/dsb -p hi', null],
  ['sh /usr/local/bin/dsb', 'dsb'],
  ['node /usr/lib/node_modules/@innocarpe/deepseek-build/npm/bin/dsb.js -p hi', null],
  ['node /usr/lib/node_modules/@innocarpe/deepseek-build/npm/bin/dsb.js', 'dsb'],
  ['node /usr/local/lib/node_modules/@deepseek-ai/dsh/lib/bin.js web', null],
  ['node /usr/local/lib/node_modules/@deepseek-ai/dsh/lib/bin.js', 'dsh']
])('filters headless flags only after the interpreter entrypoint of %s', (commandLine, agent) => {
  expect(recognizeAgentProcessFromCommandLine(commandLine)?.agent ?? null).toBe(agent)
})

it.each([['& "C:\\Program Files\\Vendor\\opencode.exe" --model x', 'opencode']])(
  'recognizes the program behind PowerShell & in %s',
  (commandLine, agent) => {
    expect(recognizeAgentProcessFromCommandLine(commandLine)?.agent ?? null).toBe(agent)
  }
)
