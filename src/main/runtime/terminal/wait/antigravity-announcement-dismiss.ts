import type { TuiAgent } from '../../../../shared/agent-launch/catalog/tui-agent'
import type { RuntimeTerminalWait } from '../../../../shared/terminal/runtime/runtime-terminal-contracts'
import type { OrcaRuntimeService } from '../../orca-runtime'
import type { LaunchedAgentForeground } from './launched-agent-foreground'

export type AntigravityAnnouncementDismissRuntime = Pick<
  OrcaRuntimeService,
  'readTerminal' | 'sendTerminal'
> &
  Partial<Pick<OrcaRuntimeService, 'subscribeToTerminalData' | 'getTerminalPtyIdForHandle'>> & {
    readLaunchedAgentForeground?: (
      ptyId: string,
      agent: 'antigravity'
    ) => Promise<LaunchedAgentForeground>
  }

/** Wait for fresh worker TUI readiness; Antigravity's dismissible startup announcement cards are gone. */
export async function waitForLaunchTuiIdle(
  runtime: Pick<OrcaRuntimeService, 'waitForTerminal'> &
    Partial<AntigravityAnnouncementDismissRuntime>,
  handle: string,
  _agent: TuiAgent,
  timeoutMs: number,
  signal?: AbortSignal
): Promise<RuntimeTerminalWait> {
  return runtime.waitForTerminal(handle, {
    condition: 'tui-idle',
    timeoutMs,
    launchReadiness: true,
    ...(signal ? { signal } : {})
  })
}
