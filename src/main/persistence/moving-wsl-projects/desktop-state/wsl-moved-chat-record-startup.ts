import { loadWslMoveFence } from '../quiescence/wsl-move-scope-guard'
import { loadWslMovedChatRecord } from './wsl-moved-chat-record'
import { isEnterpriseFeatureEnabled } from '../../../../shared/enterprise'

/** The move fence, then the moved-chat record checked against it, before any runtime reader runs. */
export async function loadWslMoveFenceAndMovedChats(userDataPath: string): Promise<void> {
  if (!isEnterpriseFeatureEnabled('wslHosts')) {
    return
  }
  loadWslMoveFence(userDataPath)
  await loadWslMovedChatRecord(userDataPath)
}
