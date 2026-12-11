import {
  currentWorkerEntryLayout,
  resolveWorkerThreadEntryPath
} from '../worker-threads/worker-thread-entry-path'

/** Mobile maps voice_model_not_ready: to host-supported model setup, including hosts with no recognizer. */
export const LOCAL_SPEECH_UNAVAILABLE_ERROR = 'voice_model_not_ready:unavailable'

export function getSttWorkerPath(): string {
  return resolveWorkerThreadEntryPath(currentWorkerEntryLayout(__dirname), 'stt-worker.js')
}

export function getSpeechEngineModulesDir(): string | null {
  return null
}

export function hasLocalSpeechRecognizer(): boolean {
  return false
}
