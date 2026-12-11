export type ProfileStateWriterDiagnosticRequest = {
  command: string
  requestId: number
  acknowledgedRevision: number
}

export type ProfileStateWriterSlowPhase = 'awaiting-reply' | 'awaiting-exit'

/** The crash-reporting sink is gone; writer diagnostics keep their call sites' contract. */
export function recordProfileStateWriterSlow(
  _request: ProfileStateWriterDiagnosticRequest & {
    phase: ProfileStateWriterSlowPhase
    elapsedMs: number
  }
): void {}

export function recordProfileStateWriterFault(
  _error: unknown,
  _active: { command: string; id: number } | undefined,
  _acknowledgedRevision: number,
  _exitCode?: number
): void {}

export function recordProfileStateWriteFailureReport(
  _error: unknown,
  _presentation: 'dialog' | 'deferred' | 'suppressed' | 'duplicate'
): void {}
