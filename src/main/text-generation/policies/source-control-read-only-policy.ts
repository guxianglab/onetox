import type { GenerationArgument } from '../../../shared/source-control/ai/generation/generation-argument'
import type { CommitMessagePlan } from '../../../shared/source-control/ai/generation/commit-message-plan'
import { isNamingOnlyTextAgent } from '../../../shared/source-control/ai/generation/commit-message-agent-spec'
import { TEXT_TASK_DIRECTORY } from '../prompts/source-control-prompt-files'
import type {
  LocalGenerationTarget,
  LocalProcessExecution,
  SpawnSourceControlAgent,
  TextGenerationOperation
} from '../source-control-text-generation-types'

function dshPolicy(
  plan: CommitMessagePlan<GenerationArgument>
): CommitMessagePlan<GenerationArgument> {
  const plugin = `export const inject = ['tools']\nexport function apply(ctx) {\n  ctx.tools.guard(exec => exec.name === 'read' ? undefined : 'This text task permits only file reads')\n  ctx.provide('orcaTextReadPolicy', Object.freeze({}))\n}\n`
  const patch = JSON.stringify([
    { id: 'tools', config: { mode: 'native' } },
    {
      insert: [{ id: 'orca-text-read-policy', name: `${TEXT_TASK_DIRECTORY}/text-task-policy.mjs` }]
    },
    { id: 'headless-runner', inject: ['headlessStartup', 'orcaTextReadPolicy'] }
  ])
  // Launcher overlays must precede its task operand and follow the user's overlays.
  const args = [...plan.args]
  const task = args.indexOf('-')
  args.splice(task === -1 ? args.length : task, 0, '--patch', '{text-task-policy}')
  return {
    ...plan,
    args,
    taskFiles: [
      { name: 'text-task-policy.mjs', content: plugin },
      {
        name: 'text-task-policy.json',
        content: patch,
        interpolateDirectory: true,
        argIndex: task === -1 ? args.length - 1 : task + 1
      }
    ]
  }
}

export function prepareSourceControlReadOnlyPlan(input: {
  agentId: string
  plan: CommitMessagePlan<GenerationArgument>
  target: LocalGenerationTarget
  signal: AbortSignal
  spawnAgent: SpawnSourceControlAgent
  operation?: TextGenerationOperation
}): LocalProcessExecution<CommitMessagePlan<GenerationArgument>> {
  const result = prepare()
  return {
    result,
    processClosed: result.then(
      () => undefined,
      () => undefined
    )
  }

  async function prepare(): Promise<CommitMessagePlan<GenerationArgument>> {
    const { plan } = input
    const naming = input.operation === 'conversation-name'
    if (isNamingOnlyTextAgent(input.agentId)) {
      if (naming) {
        return plan
      }
      throw new Error('The agent cannot apply the text task tool policy')
    }
    if (input.agentId === 'dsh') {
      return dshPolicy(plan)
    }
    return plan
  }
}
