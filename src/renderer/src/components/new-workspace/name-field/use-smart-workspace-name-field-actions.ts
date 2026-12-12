import { useCallback } from 'react'
import type React from 'react'
import {
  applyWorkspaceEmojiSuggestion,
  type WorkspaceEmojiReplacement,
  type getActiveWorkspaceEmojiShortcode
} from '@/lib/workspace/display/workspace-emoji-shortcodes'
import type { StandardEmojiShortcodeEntry } from '../../../../../shared/text/emoji-shortcode-catalog'
import type { RowEntry, SmartWorkspaceNameFieldProps } from './smart-workspace-name-field-model'
import type { useWorkItemSourceSearch } from '../source-search/use-work-item-source-search'
import type { useSmartWorkspaceFieldFocusControls } from './use-smart-workspace-field-focus-controls'
import type { useWorkItemSourcePresentation } from '../source-search/use-work-item-source-presentation'
import { openAppHttpLink } from '@/lib/browser/navigation/app-http-link-open'

type Foundation = ReturnType<typeof useWorkItemSourceSearch> &
  SmartWorkspaceNameFieldProps &
  ReturnType<typeof useSmartWorkspaceFieldFocusControls>
type Presentation = ReturnType<typeof useWorkItemSourcePresentation> & {
  activeEmojiShortcode: ReturnType<typeof getActiveWorkspaceEmojiShortcode>
}

function scheduleEmojiInputFocus(
  frameRef: React.RefObject<number | null>,
  inputRef: React.RefObject<HTMLInputElement | null>,
  replacement: WorkspaceEmojiReplacement
): void {
  frameRef.current = requestAnimationFrame(() => {
    frameRef.current = null
    inputRef.current?.focus({ preventScroll: true })
    inputRef.current?.setSelectionRange(replacement.cursor, replacement.cursor)
  })
}

export function useSmartWorkspaceNameFieldActions(
  foundation: Foundation,
  presentation: Presentation
) {
  const {
    onBranchSelect,
    onGitLabItemSelect,
    onValueChange,
    setOpen,
    selectedSource,
    setEmojiCursor,
    cancelLocalInputFocusFrame,
    localInputFocusFrameRef,
    localInputRef,
    value
  } = foundation
  const { activeEmojiShortcode } = presentation

  const handleSelect = useCallback(
    (row: RowEntry) => {
      // Why: held rows remain selectable while the live query leads debounce.
      if (row.kind === 'use-name' || row.kind === 'create-branch') {
        onValueChange(row.name)
      } else if (row.kind === 'gitlab') {
        onGitLabItemSelect?.(row.item)
      } else {
        onBranchSelect(row.refName, row.localBranchName)
      }
      setOpen(false)
    },
    [onBranchSelect, onGitLabItemSelect, onValueChange, setOpen]
  )
  const openSelectedSource = useCallback((): void => {
    if (selectedSource?.url) {
      openAppHttpLink(selectedSource.url)
    }
  }, [selectedSource?.url])
  const applyEmojiReplacement = useCallback(
    (replacement: WorkspaceEmojiReplacement): void => {
      onValueChange(replacement.value)
      setEmojiCursor(null)
      cancelLocalInputFocusFrame()
      scheduleEmojiInputFocus(localInputFocusFrameRef, localInputRef, replacement)
    },
    [
      cancelLocalInputFocusFrame,
      localInputFocusFrameRef,
      localInputRef,
      onValueChange,
      setEmojiCursor
    ]
  )
  const handleEmojiSelect = useCallback(
    (suggestion: StandardEmojiShortcodeEntry): void => {
      if (!activeEmojiShortcode) {
        return
      }
      applyEmojiReplacement(applyWorkspaceEmojiSuggestion(value, activeEmojiShortcode, suggestion))
    },
    [activeEmojiShortcode, applyEmojiReplacement, value]
  )

  return {
    handleSelect,
    openSelectedSource,
    applyEmojiReplacement,
    handleEmojiSelect
  }
}
