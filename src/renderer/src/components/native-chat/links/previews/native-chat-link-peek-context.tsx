import { createContext, useMemo, type ReactNode } from 'react'
import { useAppStore } from '@/store'
import type { NativeChatFileLinkContext } from '../actions/native-chat-file-link-context'

export type NativeChatLinkPeek = {
  /** Null while web link previews are turned off. */
  webPreviews: { runtimeEnvironmentId: string | null } | null
}

export const NativeChatLinkPeekContext = createContext<NativeChatLinkPeek>({
  webPreviews: null
})

/** Resolved once per chat; every message's links read it. */
export function NativeChatLinkPeekProvider({
  fileLinkContext,
  children
}: {
  fileLinkContext: NativeChatFileLinkContext | null
  children: ReactNode
}): React.JSX.Element {
  const webPreviewsEnabled = useAppStore(
    (state) => state.settings?.nativeChatLinkPreviews !== false
  )
  const runtimeEnvironmentId = fileLinkContext?.runtimeEnvironmentId ?? null
  const value = useMemo(
    () => ({
      webPreviews: webPreviewsEnabled ? { runtimeEnvironmentId } : null
    }),
    [runtimeEnvironmentId, webPreviewsEnabled]
  )
  return (
    <NativeChatLinkPeekContext.Provider value={value}>
      {children}
    </NativeChatLinkPeekContext.Provider>
  )
}
