export const WSL_TRANSCRIPT_RUNNING_OBSERVATION_MS = 5_000
export const WSL_TRANSCRIPT_FIRST_OBSERVATION_MS = 2_000

type RunningDistrosCallback = (runningDistros: readonly string[]) => Promise<void> | void

export function observeWslTranscriptRunningState(
  _path: string,
  _onRunning: () => Promise<void> | void,
  _onStopped: () => Promise<void> | void
): () => void {
  return () => {}
}

export function observeRunningWslDistros(_callback: RunningDistrosCallback): () => void {
  return () => {}
}
