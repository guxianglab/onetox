// The lines about what an agent switched mid-chat: its model, or a
// permission pick waiting for the next message.

import type { Translate } from '@/i18n/use-translate'
import { agentPermissionSettingsSourceName } from '../../../../../../shared/agent-launch/permissions/agent-permission-settings-source'
import * as Fallback from '../../../../../../shared/native-chat/transcript/notices/claude-model-fallback'
import {
  AGENT_PERMISSION_NEXT_MESSAGE_COPY,
  AGENT_PERMISSION_OWN_NEXT_MESSAGE_COPY
} from '../../../../../../shared/native-chat/transcript/notices/agent-permission-next-message-notice'
import type { NativeChatNoticeLook } from '../../../../../../shared/native-chat/transcript/notices/native-chat-notice'
import { nativeChatPermissionModeLabel } from '../../session/options/controls/native-chat-permission-mode-labels'

export function nativeChatSwitchNoticeText(
  look: Extract<
    NativeChatNoticeLook,
    { kind: 'model-fallback' | 'permission-next-message' }
  >,
  t: Translate
): string {
  if (look.kind === 'permission-next-message') {
    return look.mode === 'own'
      ? t(
          'components.native-chat.notices.permissionOwnNextMessage',
          AGENT_PERMISSION_OWN_NEXT_MESSAGE_COPY,
          { agent: agentPermissionSettingsSourceName(look.agent) }
        )
      : t(
          'components.native-chat.notices.permissionNextMessage',
          AGENT_PERMISSION_NEXT_MESSAGE_COPY,
          { mode: nativeChatPermissionModeLabel(look.mode, t) }
        )
  }
  return t(
    'components.native-chat.notices.modelFallback',
    Fallback.CLAUDE_MODEL_FALLBACK_COPY,
    Fallback.claudeModelFallbackLabels(look)
  )
}
