import type { RuntimeStore } from '../../../runtime/construction/runtime-store-contract'
import { forgetHostNativeChats, listHostNativeChats } from './deleted-workspace-native-chats'
import type {
  ChatHistorySweepOptions,
  ChatHistorySweepParts,
  ChatHistorySweepDeps
} from './deleted-workspace-chat-history-sweep'
import { sweepDeletedWorkspaceChatHistory } from './deleted-workspace-chat-history-sweep'

/** The explicit backfill / sweep against this host's real session history. */
export function deleteChatHistoryOfDeletedWorkspaces(
  store: RuntimeStore,
  signal: AbortSignal,
  onlyOrcaChats?: ReadonlySet<string>,
  options?: ChatHistorySweepOptions
): Promise<ChatHistorySweepParts> {
  const deps: ChatHistorySweepDeps = {
    store,
    now: Date.now(),
    signal,
    ...options,
    nativeBudgetEndsAt: onlyOrcaChats ? options?.budgetEndsAt : undefined,
    listNativeChats: onlyOrcaChats
      ? () => listHostNativeChats().filter((chat) => onlyOrcaChats.has(chat.sessionId))
      : listHostNativeChats,
    forgetNativeChats: (chats, shouldForget) =>
      forgetHostNativeChats(chats, shouldForget, options?.orcaChatDeletion),
    isOrcaChatsEnabled: () => store.getSettings().deleteOrcaChatsWithWorkspace === true
  }
  return sweepDeletedWorkspaceChatHistory(deps)
}
