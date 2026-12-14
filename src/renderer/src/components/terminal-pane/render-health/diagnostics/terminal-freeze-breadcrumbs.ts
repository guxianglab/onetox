// Keep bounded delivery/visibility/restore history so freeze reports explain the transitions preceding the snapshot.
import {
  type PtyDeliveryBreadcrumb,
  createPtyDeliveryBreadcrumbRing
} from '../../../../../../shared/terminal/pty/diagnostics/pty-delivery-diagnostics'
import {
  recordTerminalWebglDiagnostic,
  setTerminalWebglDiagnosticRecorder
} from '../../../../../../shared/terminal/diagnostics/terminal-webgl-diagnostics'
import { maybeStartTerminalRenderDesyncSentinel } from '../terminal-render-desync-trigger'

const rendererDeliveryBreadcrumbs = createPtyDeliveryBreadcrumbRing()
const ATLAS_FONT_PROBE_MISMATCH = 'atlas-font-probe-mismatch'

export function recordTerminalFreezeBreadcrumb(
  kind: string,
  detail?: PtyDeliveryBreadcrumb['detail']
): void {
  rendererDeliveryBreadcrumbs.record(kind, detail)
}

export function recordTerminalFreezeGateBreadcrumb(hidden: boolean, ptyId: string): void {
  rendererDeliveryBreadcrumbs.recordGate(
    hidden ? 'renderer-gate-mark' : 'renderer-gate-unmark',
    ptyId
  )
}

// Lib WebGL code reports through a shared sink to avoid a components-layer import.
setTerminalWebglDiagnosticRecorder((kind, detail) => {
  rendererDeliveryBreadcrumbs.record(kind, detail)
})

// Bootstrap the opt-in production sentinel independently of pane mounting; disabled unless localStorage enables it.
maybeStartTerminalRenderDesyncSentinel()

// The patched WebGL atlas reports failed ctx.font assignments through this global; upstream coalescing bounds rasterization storms.
type AtlasFontProbeMismatch = { desired?: string; actual?: string }
;(globalThis as { __orcaAtlasFontProbe?: (mismatch: AtlasFontProbeMismatch) => void })[
  '__orcaAtlasFontProbe'
] = (mismatch) => {
  recordTerminalWebglDiagnostic(ATLAS_FONT_PROBE_MISMATCH, {
    desired: mismatch?.desired ?? null,
    actual: mismatch?.actual ?? null
  })
}

export function getTerminalFreezeBreadcrumbs(): PtyDeliveryBreadcrumb[] {
  return rendererDeliveryBreadcrumbs.snapshot()
}
