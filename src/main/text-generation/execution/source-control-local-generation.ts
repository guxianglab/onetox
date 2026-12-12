import type { GenerationArgument } from '../../../shared/source-control/ai/generation/generation-argument'
import { mergeCommandEnvironment } from '../../../shared/shell/launch/command-environment'
import type { CommitMessagePlan } from '../../../shared/source-control/ai/generation/commit-message-plan'
import {
  clearLocalGenerationCancelToken,
  localGenerationLaneKey,
  setLocalGenerationCancelToken
} from './source-control-generation-lanes'
import { runLocalSourceControlPlan } from './source-control-local-process'
import { prepareSourceControlReadOnlyPlan } from '../policies/source-control-read-only-policy'
import { SOURCE_CONTROL_GENERATION_TIMEOUT_MS } from './source-control-generation-limits'
import { textGenerationFailure } from '../../../shared/text-generation/text-generation-failure-copy'
import type {
  InternalTextGenerationResult,
  LocalGenerationTarget,
  LocalProcessExecution,
  SpawnSourceControlAgent,
  TextGenerationOperation
} from '../source-control-text-generation-types'

/** Agents whose launch runs through the read-only preparation policy. */
const POLICY_AGENT_IDS: ReadonlySet<string> = new Set(['dsh'])

export function runLocalPlanForAgent(input: {
  agentId: string
  plan: CommitMessagePlan<GenerationArgument>
  target: LocalGenerationTarget
  operation: TextGenerationOperation
  spawnAgent: SpawnSourceControlAgent
  shouldExecute?: () => boolean
  /** How long the agent may run; the source-control default when absent. */
  timeoutMs?: number
}): Promise<InternalTextGenerationResult> {
  const needsPolicy = POLICY_AGENT_IDS.has(input.agentId)
  const target = {
    ...input.target,
    env: mergeCommandEnvironment(input.target.env, input.plan.env, process.platform)
  }
  const totalTimeoutMs = input.timeoutMs ?? SOURCE_CONTROL_GENERATION_TIMEOUT_MS
  const launch = (plan: CommitMessagePlan<GenerationArgument>, timeoutMs?: number) =>
    runLocalSourceControlPlan({
      plan,
      cwd: input.target.cwd,
      env: target.env,
      operation: input.operation,
      laneId: input.target.laneId,
      wslDistro: input.target.wslDistro,
      spawnAgent: input.spawnAgent,
      timeoutMs: timeoutMs ?? input.timeoutMs
    })
  const prepare = (): LocalProcessExecution<InternalTextGenerationResult> => {
    const result = Promise.withResolvers<InternalTextGenerationResult>()
    const canceled = new AbortController()
    const deadlineAt = Date.now() + totalTimeoutMs
    const deadline = AbortSignal.timeout(totalTimeoutMs)
    const signal = AbortSignal.any([canceled.signal, deadline])
    const lane = localGenerationLaneKey(input.operation, input.target.cwd, input.target.laneId)
    const failure = (): InternalTextGenerationResult =>
      canceled.signal.aborted || input.shouldExecute?.() === false
        ? { success: false, error: 'Generation canceled.', canceled: true }
        : {
            success: false,
            ...(deadline.aborted
              ? textGenerationFailure('timedOut', {
                  seconds: totalTimeoutMs / 1000
                })
              : textGenerationFailure('agentCouldNotStart', { label: input.plan.label }))
          }
    const abort = () => result.resolve(failure())
    const cancel = () => canceled.abort()
    setLocalGenerationCancelToken(lane, cancel)
    signal.addEventListener('abort', abort, { once: true })
    let preparation: LocalProcessExecution<CommitMessagePlan<GenerationArgument>> | undefined
    let execution: LocalProcessExecution<InternalTextGenerationResult> | undefined
    const processClosed = (async () => {
      try {
        if (input.shouldExecute?.() === false) {
          canceled.abort()
        }
        signal.throwIfAborted()
        preparation = prepareSourceControlReadOnlyPlan({ ...input, target, signal })
        const plan = await preparation.result
        await preparation.processClosed
        signal.throwIfAborted()
        if (input.shouldExecute?.() === false) {
          canceled.abort()
          signal.throwIfAborted()
        }
        signal.removeEventListener('abort', abort)
        execution = launch(plan, Math.max(1, deadlineAt - Date.now()))
        result.resolve(await execution.result)
      } catch {
        result.resolve(failure())
      } finally {
        signal.removeEventListener('abort', abort)
        clearLocalGenerationCancelToken(lane, cancel)
        await preparation?.processClosed
        await execution?.processClosed
      }
    })()
    return { result: result.promise, processClosed }
  }
  const start = ():
    | LocalProcessExecution<InternalTextGenerationResult>
    | Promise<LocalProcessExecution<InternalTextGenerationResult>> => {
    if (needsPolicy) {
      return prepare()
    }
    return input.shouldExecute?.() === false
      ? {
          result: Promise.resolve({
            success: false,
            error: 'Generation canceled.',
            canceled: true
          }),
          processClosed: Promise.resolve()
        }
      : launch(input.plan)
  }
  const execution = start()
  return Promise.resolve(execution).then((settled) =>
    input.shouldExecute ? settled.result.finally(() => settled.processClosed) : settled.result
  )
}
