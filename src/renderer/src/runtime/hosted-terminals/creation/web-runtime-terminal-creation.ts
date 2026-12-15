import { createWebRuntimeSessionTerminalResult } from './web-runtime-terminal-create-operation'
import { resolveWebRuntimeSessionEnvironmentId } from '../../web-session-tabs-sync/workspace-selection/web-runtime-session-workspace-routing'
import { useAppStore } from '../../../store/index'
import { cancelPendingBotThreadOpen } from '@/lib/agent-session/open/bot-thread-open-lifecycle'
import type {
  CreateWebRuntimeSessionTerminalArgs,
  WebRuntimeTerminalCreateOutcome,
  CreateWebRuntimeSessionTerminalOnHostArgs,
  CreatedWebRuntimeSessionTerminal
} from './terminal-create-contracts'
import { notifyWebRuntimeTerminalCreateFailure } from './web-runtime-terminal-create-failure-notice'
import { webTerminalMirroredTabId } from '../placement/web-session-terminal-placement'

type TerminalCreateOptions = { notifyFailure?: boolean; userAct?: boolean }

/**
 * Toast host failure here because no mirrored pane can show it; callers reporting themselves use
 * notifyFailure:false. `userAct` marks a New Terminal the user asked for: its failure is always
 * toasted, however the host refused it.
 */
export async function createWebRuntimeSessionTerminal(
  args: CreateWebRuntimeSessionTerminalArgs,
  options: TerminalCreateOptions = {}
): Promise<WebRuntimeTerminalCreateOutcome> {
  const environmentId = resolveWebRuntimeSessionEnvironmentId(
    args.environmentId,
    useAppStore.getState().settings?.activeRuntimeEnvironmentId
  )
  return await createWebRuntimeTerminal(args, options, () =>
    createWebRuntimeSessionTerminalResult({ ...args, environmentId })
  )
}

export async function createWebRuntimeSessionTerminalOnHost(
  args: CreateWebRuntimeSessionTerminalOnHostArgs,
  options: TerminalCreateOptions = {}
): Promise<WebRuntimeTerminalCreateOutcome> {
  return await createWebRuntimeTerminal(args, options, () =>
    createWebRuntimeSessionTerminalResult(args)
  )
}

async function createWebRuntimeTerminal(
  args: CreateWebRuntimeSessionTerminalArgs,
  options: TerminalCreateOptions,
  create: () => Promise<CreatedWebRuntimeSessionTerminal>
): Promise<WebRuntimeTerminalCreateOutcome> {
  if (options.userAct && args.activate !== false) {
    cancelPendingBotThreadOpen()
  }
  const notify = (message: string): void => {
    if (options.notifyFailure !== false) {
      notifyWebRuntimeTerminalCreateFailure(message, {
        environmentId: args.environmentId ?? null,
        worktreeId: args.worktreeId
      })
    }
  }
  const created = await create()
  // A New Terminal the user asked for always says why it failed.
  if (created.outcome.status === 'failed' && (created.hostFailed || options.userAct)) {
    notify(created.outcome.message)
  }
  return created.outcome.status === 'created' && created.hostTabId
    ? { ...created.outcome, mirroredTabId: webTerminalMirroredTabId(created.hostTabId) }
    : created.outcome
}
