import type { TuiAgent } from '../../../../shared/agent-launch/catalog/tui-agent'
import { resolveDraftPasteReadyTimeoutMs } from '../../../../shared/agent-launch/startup/readiness/draft-paste-ready-timeout'
import type { LaunchedAgentForeground } from './launched-agent-foreground'
import { readFreshComposerHold } from './launched-agent-composer-readiness'
import type { RuntimePtyWorktreeRecord } from '../records/runtime-terminal-state-records'
import { readTerminalWaitText } from './terminal-wait-tail-state'
import {
  waitForWorktreeStartupDraft,
  type WorktreeStartupReadinessHost
} from '../../workspaces/startup/runtime-worktree-startup-readiness'

/** A startup dialog or hold anchor on the pane's tail or screen vetoes a ready signal. */
export function readPtyFreshComposerHold(
  pty: Pick<RuntimePtyWorktreeRecord, 'tailBuffer' | 'tailPartialLine' | 'tailPreview'> | undefined,
  screenLines: readonly string[] | null
): 'dialog' | 'starting' | null {
  return pty ? readFreshComposerHold(readTerminalWaitText(pty), screenLines) : null
}

export type FreshComposerPtyHost = {
  readiness: WorktreeStartupReadinessHost
  readHold: (ptyId: string) => 'dialog' | 'starting' | null
  readForeground: (ptyId: string, agent: TuiAgent) => Promise<LaunchedAgentForeground>
}

/** An agent ready signal on one PTY with no startup dialog and no shell in front; null on timeout or stop. */
export function waitForFreshComposerOnPty(
  host: FreshComposerPtyHost,
  ptyId: string | null,
  agent: TuiAgent,
  timeoutMs: number,
  options: { requireComposerMarker: boolean; stopOnDialog: boolean; stop: AbortController }
): Promise<string | null> {
  const { stop } = options
  return waitForWorktreeStartupDraft(
    { ...host.readiness, getPtyId: () => ptyId },
    ptyId ?? '',
    agent,
    {
      timeoutMs,
      requireComposerMarker: options.requireComposerMarker,
      // Every caller pastes and then presses Enter: a worker brief, a launch prompt or a send.
      submit: true,
      signal: stop.signal,
      isShellInFront: async (ownerPtyId) =>
        (await host.readForeground(ownerPtyId, agent)) === 'shell',
      accept: (readyPtyId) => {
        const hold = host.readHold(readyPtyId)
        if (hold === 'dialog' && options.stopOnDialog) {
          stop.abort()
        }
        return hold === null
      }
    }
  )
}

/** Watched from launch: the replay buffer loses the startup marker on a busy pane, so a send cannot check it later.
 *  The paste-before-composer watch only ever applied to Claude, so nothing is watched now. */
export function watchLaunchComposer(
  _watches: Map<string, Promise<boolean>>,
  _host: FreshComposerPtyHost,
  _ptyId: string,
  _agent: TuiAgent | null
): void {
  // No retained agent pastes before its composer mounts.
}
