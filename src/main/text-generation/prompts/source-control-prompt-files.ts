import type { GenerationArgument } from '../../../shared/source-control/ai/generation/generation-argument'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { getUtf8ChunkEndIndex } from '../../../shared/text/utf8-byte-limits'
import type { CommitMessagePlan } from '../../../shared/source-control/ai/generation/commit-message-plan'

// Reserve the transport signature under the native text attachment cap.
const PAYLOAD_BYTES = 5 * 1024 * 1024 - 3
export const TEXT_TASK_DIRECTORY = '__ORCA_TEXT_TASK_DIRECTORY__'

function generationFiles(plan: CommitMessagePlan<GenerationArgument>) {
  const files: {
    name: string
    content: string
    argIndex?: number
    attachment?: boolean
    interpolateDirectory?: boolean
  }[] = []
  if (plan.promptFile) {
    for (const content of promptFileContents(plan.promptFile.content)) {
      files.push({
        name: `prompt-${files.length + 1}.txt`,
        content,
        argIndex: plan.promptFile.argIndex,
        attachment: true
      })
    }
  }
  for (const file of plan.taskFiles ?? []) {
    if (!/^[a-zA-Z0-9_-]+\.[a-zA-Z0-9]+$/.test(file.name)) {
      throw new Error('Invalid text task artifact name')
    }
    files.push(file)
  }
  return files
}

function materializedPlan<T extends GenerationArgument>(
  plan: CommitMessagePlan<T>,
  directory: string,
  files: ReturnType<typeof generationFiles>
) {
  const substitutions = new Map<number, string[]>()
  if (plan.promptFile) {
    substitutions.set(plan.promptFile.argIndex, [])
  }
  for (const file of files) {
    if (file.argIndex === undefined) {
      continue
    }
    const path = `${directory}/${file.name}`
    const values = substitutions.get(file.argIndex) ?? []
    values.push(file.attachment ? `@${path}` : path)
    substitutions.set(file.argIndex, values)
  }
  const args: (T | string)[] = [...plan.args]
  for (const [index, values] of [...substitutions].sort(([left], [right]) => right - left)) {
    args.splice(index, 1, ...values)
  }
  return { ...plan, args }
}

function policyContent(
  file: ReturnType<typeof generationFiles>[number],
  directory: string
): string {
  return file.interpolateDirectory
    ? file.content.replaceAll(
        TEXT_TASK_DIRECTORY,
        JSON.stringify(directory.replaceAll('\\', '/')).slice(1, -1)
      )
    : file.content
}

export function* promptFileContents(content: string): Generator<string> {
  for (let start = 0; start < content.length;) {
    const end = getUtf8ChunkEndIndex(content, start, PAYLOAD_BYTES)
    yield `\uFEFF${content.slice(start, end)}`
    start = end
  }
}

export function stageLocalPromptFiles<T extends GenerationArgument>(
  plan: CommitMessagePlan<T>,
  own: (directory: string) => void
): CommitMessagePlan<T | string> {
  const files = generationFiles(plan)
  if (!files.length && !plan.promptFile) {
    return plan
  }
  const directory = mkdtempSync(join(tmpdir(), 'orca-generation-'))
  own(directory)
  for (const file of files) {
    writeFileSync(join(directory, file.name), policyContent(file, directory), { mode: 0o600 })
  }
  return materializedPlan(plan, directory, files)
}
