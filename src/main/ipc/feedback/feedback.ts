import type { IpcHandleRegistrar } from '../lazy-ipc-handle-group'
import type {
  FeedbackSubmitArgs,
  FeedbackSubmitResult
} from '../../../shared/feedback/feedback-submit-contract'

// Enterprise hard-slim build: the feedback upload endpoint (orca.dev/v1/feedback) was removed
// (Wave 3). The dialog stays; submitting answers a clear refusal and nothing is uploaded.

export function registerFeedbackHandlers(ipc: IpcHandleRegistrar): void {
  ipc.handle('feedback:submit', (_event, _args: FeedbackSubmitArgs): FeedbackSubmitResult => {
    return {
      ok: false,
      status: null,
      error: 'Feedback upload is not available in this build.'
    }
  })
}
