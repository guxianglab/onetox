import type { RuntimeTerminalClose } from '../../../../shared/terminal/runtime/runtime-terminal-contracts'
import type { RpcContext } from '../core'

type TerminalCloseMethod = 'terminal.close' | 'terminal.closeTab'
type TerminalCloseTargetKind = 'terminal' | 'terminal-tab'

export function withTerminalCloseAttribution(
  _method: TerminalCloseMethod,
  _context: Pick<
    RpcContext,
    'runtime' | 'clientKind' | 'pairedDeviceId' | 'connectionId' | 'requestId'
  >,
  _targetKind: TerminalCloseTargetKind,
  _terminal: string,
  close: () => Promise<RuntimeTerminalClose>
): Promise<RuntimeTerminalClose> {
  // Observability spans are gone: attribution is a pass-through now.
  return close()
}
