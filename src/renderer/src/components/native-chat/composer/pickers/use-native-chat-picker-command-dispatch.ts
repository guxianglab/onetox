import { useCallback, type Dispatch, type SetStateAction } from 'react'
import type { AgentType } from '../../../../../../shared/agent-status/contracts/agent-status-types'
import {
  emitNativeChatMessageSent,
  emitNativeChatPickerItemAccepted
} from '@/components/native-chat/telemetry/native-chat-telemetry'
import {
  sendNativeChatMessage,
  sendNativeChatTypedCommand,
  type NativeChatSendHandle
} from '../../session/terminal/send/native-chat-runtime-send'
import {
  nativeChatComposerTargetIsRemote,
  type NativeChatResolvedTarget
} from '../submit/native-chat-composer-target'
import type { NativeChatPickerItem } from '../../../../../../shared/native-chat/input/composer/native-chat-picker-items'
import type { NativeChatSendLifecycle } from '../../session/terminal/send/use-native-chat-send-lifecycle'

export function useNativeChatPickerCommandDispatch(args: {
  agent: AgentType
  disabled: boolean
  resolveTarget: () => NativeChatResolvedTarget | null
  onSlashCommand?: (command: string, output?: string) => void
  onCommandSent?: (command: string, delivery: NativeChatSendHandle) => void
  onSubmitted?: () => void
  trackPendingSend: NativeChatSendLifecycle['trackPendingSend']
  setDraft: (value: string) => void
  setCaret: Dispatch<SetStateAction<number>>
  setActiveSuggestion: Dispatch<SetStateAction<number>>
  clearSkillOrigin: () => void
  clearImageAttachments: () => void
  setNotice: (notice: string | null) => void
}): (command: Extract<NativeChatPickerItem, { kind: 'command' }>) => void {
  const {
    agent,
    disabled,
    resolveTarget,
    onSlashCommand,
    onCommandSent,
    onSubmitted,
    trackPendingSend,
    setDraft,
    setCaret,
    setActiveSuggestion,
    clearSkillOrigin,
    clearImageAttachments,
    setNotice
  } = args
  return useCallback(
    (command) => {
      const text = `/${command.name}`
      const target = resolveTarget()
      if (!target || disabled) {
        return
      }
      const delivery =
        agent === 'codex'
          ? sendNativeChatTypedCommand(target.ptyId, text)
          : sendNativeChatMessage(target.ptyId, text)
      trackPendingSend(delivery)
      emitNativeChatPickerItemAccepted({ agent, itemKind: 'command' })
      // Match typed-command composer cleanup; stale attachments must not ride the next prompt.
      onSlashCommand?.(text)
      onCommandSent?.(text, delivery)
      emitNativeChatMessageSent({
        agent,
        runtime: nativeChatComposerTargetIsRemote(target.ptyId) ? 'remote' : 'local'
      })
      onSubmitted?.()
      setDraft('')
      setCaret(0)
      setActiveSuggestion(0)
      clearSkillOrigin()
      clearImageAttachments()
      setNotice(null)
    },
    [
      agent,
      clearImageAttachments,
      clearSkillOrigin,
      disabled,
      onCommandSent,
      onSlashCommand,
      onSubmitted,
      resolveTarget,
      setActiveSuggestion,
      setCaret,
      setDraft,
      setNotice,
      trackPendingSend
    ]
  )
}
