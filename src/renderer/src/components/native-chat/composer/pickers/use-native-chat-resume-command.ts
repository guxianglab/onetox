import { useCallback, type Dispatch, type RefObject, type SetStateAction } from 'react'
import { translate } from '@/i18n/i18n'
import type { Translate } from '@/i18n/use-translate'
import type { SlashCommandSuggestion } from '../../../../../../shared/native-chat/input/commands/native-chat-slash-commands'
import { withNativeChatOrcaCommands } from '../../../../../../shared/native-chat/input/commands/native-chat-orca-commands'
import type { NativeChatPickerItem } from '../../../../../../shared/native-chat/input/composer/native-chat-picker-items'
import type { NativeChatPickerState } from '@/components/native-chat/composer/pickers/use-native-chat-picker-state'
import {
  writeNativeChatComposerText,
  type NativeChatComposerInput
} from '../editor/native-chat-composer-input'
import type { NativeChatStructuredComposerTransport } from '@/components/native-chat/composer/submit/native-chat-structured-composer-transport'

const FORK_DRAFT = /^\/fork(?:\s+([\s\S]*))?$/i
const MCP_DRAFT = /^\/mcp\s*$/i

/** OneTox's /resume, /fork and /mcp rows in this app's words; a typed /resume runs the agent's own
 *  session picker, since OneTox keeps none of its own. */
export function withNativeChatResumeCommand(
  commands: readonly SlashCommandSuggestion[],
  fork = false,
  t: Translate = translate
): SlashCommandSuggestion[] {
  return withNativeChatOrcaCommands(commands, {
    resume: t('components.native-chat.resumeCommand.description', 'Open Agent Session History'),
    resumeArgumentHint: t('components.native-chat.resumeCommand.argumentHint', '[search]'),
    ...(fork
      ? {
          fork: t(
            'components.native-chat.fork.commandDescription',
            'Fork this chat from its latest response'
          )
        }
      : {})
  })
}

export type NativeChatResumeCommand = {
  matchesDraft: (draft: string) => boolean
  /** Runs a `/fork` or `/mcp` draft; false means the draft is not OneTox's. */
  consume: (draft: string) => boolean
  /** Choosing the draft-leading OneTox row runs it; mid-prompt it stays an ordinary completion. */
  interceptPick: <TItem extends NativeChatPickerItem>(
    pick: (item: TItem) => void
  ) => (item: TItem) => void
}

/** In a structured chat, `/fork` and `/mcp` are OneTox's own; neither reaches the agent. */
export function useNativeChatResumeCommand(args: {
  structuredTransport: Pick<NativeChatStructuredComposerTransport, 'fork' | 'mcpPanel'> | undefined
  picker: Pick<NativeChatPickerState, 'autocomplete' | 'isPickedSkill' | 'clearSkillOrigin'>
  editor: {
    textareaRef: RefObject<NativeChatComposerInput | null>
    setDraft: (value: string) => void
    setCaret: Dispatch<SetStateAction<number>>
    setActiveSuggestion: Dispatch<SetStateAction<number>>
  }
  setNotice: (notice: string | null) => void
}): NativeChatResumeCommand {
  const { autocomplete, isPickedSkill, clearSkillOrigin } = args.picker
  const { textareaRef, setDraft, setCaret, setActiveSuggestion } = args.editor
  const { setNotice } = args
  const structured = args.structuredTransport !== undefined
  const fork = args.structuredTransport?.fork
  const mcp = args.structuredTransport?.mcpPanel
  const openPanel = useCallback(
    (draft: string, panel: { open: () => void } | undefined): void => {
      const rest = draft.replace(/^\/\S+\s*/, '')
      // Focus before opening so closing the modal returns to the editor even after a Send click.
      textareaRef.current?.focus()
      panel?.open()
      setDraft(rest)
      setCaret(rest.length)
      setActiveSuggestion(0)
      setNotice(null)
      // The editor owns its selection; state alone leaves the caret where the command was.
      const input = textareaRef.current
      if (input) {
        writeNativeChatComposerText(input, rest, rest.length)
      }
    },
    [setDraft, setCaret, setActiveSuggestion, setNotice, textareaRef]
  )

  const runFork = useCallback(
    (draft: string): void => {
      // Why: a message after /fork has nowhere to go yet; dropping it silently would lose it.
      const notice = FORK_DRAFT.exec(draft.trim())?.[1]?.trim()
        ? translate(
            'components.native-chat.fork.commandTakesNoText',
            'Send /fork on its own, then write in the new chat.'
          )
        : (fork?.run() ?? null)
      setNotice(notice)
      if (notice !== null) {
        return
      }
      setDraft('')
      setCaret(0)
      setActiveSuggestion(0)
      const input = textareaRef.current
      if (input) {
        writeNativeChatComposerText(input, '', 0)
      }
    },
    [fork, setActiveSuggestion, setCaret, setDraft, setNotice, textareaRef]
  )

  const matchesDraft = useCallback(
    (draft: string): boolean =>
      structured &&
      !isPickedSkill(draft) &&
      // Before goal mode too, so `/mcp` never becomes an objective.
      ((mcp !== undefined && MCP_DRAFT.test(draft)) ||
        (fork !== undefined && FORK_DRAFT.test(draft.trim()))),
    [fork, isPickedSkill, mcp, structured]
  )
  const consume = useCallback(
    (draft: string): boolean => {
      if (!matchesDraft(draft)) {
        return false
      }
      if (MCP_DRAFT.test(draft)) {
        openPanel(draft, mcp)
      } else {
        runFork(draft)
      }
      return true
    },
    [matchesDraft, mcp, openPanel, runFork]
  )

  const interceptPick = useCallback(
    <TItem extends NativeChatPickerItem>(pick: (item: TItem) => void) =>
      (item: TItem) => {
        const leading = autocomplete.mode === 'slash' && autocomplete.dispatchable
        // An explicit OneTox command pick overrides an earlier same-named skill pick.
        if (leading && item.kind === 'command' && item.orcaOwned) {
          if (!(item.name === 'mcp' && mcp) && !(item.name === 'fork' && fork)) {
            pick(item)
            return
          }
          clearSkillOrigin()
          if (item.name === 'mcp') {
            openPanel(textareaRef.current?.value ?? '', mcp)
            return
          }
          // The picked token may be partial (`/fo`) with text already typed past it.
          const rest = (textareaRef.current?.value ?? '').replace(/^\/\S*/, '')
          runFork(`/fork${rest}`)
          return
        }
        pick(item)
      },
    [autocomplete, clearSkillOrigin, fork, mcp, openPanel, runFork, textareaRef]
  )

  return { consume, interceptPick, matchesDraft }
}
