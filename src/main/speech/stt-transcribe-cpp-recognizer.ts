import type { SttRecognizer, SttRecognizerInit, SttRecognizerPost } from './stt-recognizer'

export async function createTranscribeCppRecognizer(
  _init: SttRecognizerInit,
  _post: SttRecognizerPost
): Promise<SttRecognizer> {
  throw new Error('Local speech recognition is disabled in hard-slim builds')
}
