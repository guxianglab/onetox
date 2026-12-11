import type { TuiAgent } from '../../../../shared/agent-launch/catalog/tui-agent'
import type { RuntimeHeadlessTerminal } from '../records/runtime-terminal-state-records'

/** Cache the caught-up viewport check per grid state so quiet stalled launch polls scan once. */
export function hasCachedUnexpectedLaunchComposerText(args: {
  state: Pick<
    RuntimeHeadlessTerminal,
    'outputSequence' | 'unrepaintedReflowGrid' | 'launchUnexpectedComposerCache'
  > | null
  appliedSize: { cols: number; rows: number } | null
  ptyOutputSequence: number
  awaitingUserInput: boolean
  agent: TuiAgent | null
  readScreenLines: () => readonly string[] | null
  readTypedText: () => string | null
}): boolean {
  const { state, appliedSize, ptyOutputSequence, awaitingUserInput, agent } = args
  if (
    awaitingUserInput ||
    !state ||
    !appliedSize ||
    state.unrepaintedReflowGrid !== undefined ||
    state.outputSequence !== ptyOutputSequence
  ) {
    return false
  }
  const { cols, rows } = appliedSize
  const cached = state.launchUnexpectedComposerCache
  if (
    cached &&
    cached.outputSequence === state.outputSequence &&
    cached.cols === cols &&
    cached.rows === rows &&
    cached.agent === agent
  ) {
    return cached.result
  }
  const typed = args.readTypedText()
  const result = typed !== null && typed.length > 0
  state.launchUnexpectedComposerCache = {
    outputSequence: state.outputSequence,
    cols,
    rows,
    agent,
    result
  }
  return result
}
