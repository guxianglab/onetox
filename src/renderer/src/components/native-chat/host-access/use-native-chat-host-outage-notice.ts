import { connectRuntimeHostAndReloadProjects } from '@/components/status-bar/host-connections/runtime-environment-explicit-connect'
import { useNativeChatViewGuard } from '../pane/ownership/native-chat-view-memory'
import { useTranslate } from '@/i18n/use-translate'
import type { NativeChatComposerNotice } from '../composer/controls/native-chat-composer-notice'
import type { NativeChatHostOutage } from './use-native-chat-host-outage'

export function useNativeChatHostOutageNotice(
  outage: NativeChatHostOutage | null
): NativeChatComposerNotice | null {
  const t = useTranslate()
  // Kept with the chat tab: a view released mid-reconnect returns still connecting.
  const [connecting, setConnecting] = useNativeChatViewGuard('host-reconnect', false)
  const reconnect = (environmentId: string): void => {
    setConnecting(true)
    void connectRuntimeHostAndReloadProjects(environmentId).finally(() => setConnecting(false))
  }
  if (!outage) {
    return null
  }
  const offline = outage.kind === 'offline'
  return {
    key: 'host-outage',
    kind: 'host',
    tone: offline ? 'warning' : 'muted',
    text: offline
      ? t('components.native-chat.hostOutage.offline', '{{hostName}} is offline', {
          hostName: outage.hostLabel
        })
      : t('components.native-chat.hostOutage.reconnecting', '{{hostName}} is reconnecting…', {
          hostName: outage.hostLabel
        }),
    ...(outage.canReconnect
      ? {
          action: {
            label: t('components.native-chat.hostOutage.reconnect', 'Reconnect'),
            onClick: () => reconnect(outage.environmentId),
            disabled: connecting
          }
        }
      : {})
  }
}
