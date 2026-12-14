import type { SubprocessHandle } from './session-subprocess-handle'
import type { TuiAgent } from '../../../shared/agent-launch/catalog/tui-agent'
import type { PtyStartupIngressIntent } from '../../../shared/terminal/pty/ingress/pty-startup-ingress-intent'
import type { PtyOwnerBackend } from '../../../shared/terminal/pty/lifecycle/pty-owner-backend'
import type { OutputPlaneHandoverHydration } from './session-handover-state'

export type SessionOptions = {
  sessionId: string
  /** Preserved across live daemon handover so attached clients match the same incarnation. */
  incarnationId?: string
  /** Pre-populated VT checkpoint and output sequence for live daemon handover hydration. */
  handoverOutput?: OutputPlaneHandoverHydration
  cols: number
  rows: number
  terminalHandle?: string
  launchAgent?: TuiAgent
  subprocess: SubprocessHandle
  shellReadySupported: boolean
  shellReadyTimeoutMs?: number
  /** Use the daemon file log: detached stdio is ignored. */
  reportReadinessEvent?: (event: string, details: Record<string, unknown>) => void
  historySeedChunks?: readonly string[]
  historySeedAfterContent?: true
  scrollback?: number
  wslDistro?: string
  uncHost?: string | null
  // Let the host reap exited sessions and their scrollback emulators.
  onExit?: (code: number) => void
  startupIngress?: PtyStartupIngressIntent
  ownerBackend?: PtyOwnerBackend
}
