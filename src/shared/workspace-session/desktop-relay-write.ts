import type { WindowViewRecord } from '../workspace-layout/persistence/window-view-record'

/** The window's session save options: the view record of the partition (main-owned layouts), whose
 *  layout fields the snapshot carries none of. */
export type WorkspaceSessionSetOptions = {
  view?: WindowViewRecord
}

/** `skipped`: a fenced partition took nothing. */
export type WorkspaceSessionSetResult = {
  status: 'applied' | 'skipped'
}
