import { buildWindowsDispatchBriefPointer } from '../../../../../shared/orchestration/workers/dispatch-brief-pointer'

/** Build the single-line Windows brief pointer. The Codex-only sandbox hint is gone with Codex. */
export function buildWindowsDispatchBriefPointerWithHint(
  dispatchId: string,
  cli: 'orca' | 'orca-dev' | 'orca-ide' = 'orca'
): string {
  return buildWindowsDispatchBriefPointer(dispatchId, cli)
}
