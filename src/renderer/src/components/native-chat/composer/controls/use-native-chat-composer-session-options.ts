import { useCallback } from 'react'
import type { NativeChatComposerProps } from '../native-chat-composer-types'
import type { NativeChatSendHandle } from '../../session/terminal/send/native-chat-runtime-send'
import { nativeChatCommandOpensTerminal } from '../../../../../../shared/native-chat/input/commands/native-chat-agent-profiles'
import type {
  SessionOptionDescriptor,
  SessionOptionsSurface
} from '../../../../../../shared/native-chat/input/native-chat-session-options'

type ComposerSessionOptionsArgs = Pick<
  NativeChatComposerProps,
  'agent' | 'onSwitchToTerminal' | 'structuredTransport'
>

export function useNativeChatComposerSessionOptions({
  agent,
  onSwitchToTerminal,
  structuredTransport
}: ComposerSessionOptionsArgs): {
  /** Switches to Terminal once a command that opens a TUI screen is in. */
  onCommandSent: (command: string, delivery: NativeChatSendHandle) => void
  surface: SessionOptionsSurface | null
  snapshot: SessionOptionDescriptor[]
} {
  const onCommandSent = useCallback(
    (command: string, delivery: NativeChatSendHandle) => {
      if (!onSwitchToTerminal || !nativeChatCommandOpensTerminal(agent, command)) {
        return
      }
      // Why: leaving the chat cancels its pending writes, so switch only once the command is in.
      void delivery.outcome?.then((outcome) => {
        if (outcome === 'submitted') {
          onSwitchToTerminal()
        }
      })
    },
    [agent, onSwitchToTerminal]
  )
  return {
    onCommandSent,
    surface: structuredTransport?.optionsSurface ?? null,
    snapshot: structuredTransport?.optionSnapshot ?? []
  }
}
