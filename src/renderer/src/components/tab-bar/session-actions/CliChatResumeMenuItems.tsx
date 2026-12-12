import { readRuntimeStatuses } from '@/store/slices/runtime-status/views/runtime-status-owner'
import { useState } from 'react'
import { MessagesSquare } from 'lucide-react'
import { useAppStore } from '@/store/index'
import { ContextMenuItem, ContextMenuSeparator } from '@/components/ui/context-menu'
import type { TerminalTab } from '../../../../../shared/workspace-layout/terminal-tab-types'
import { useTranslate } from '@/i18n/use-translate'
import { resolveCliChatResumeSource } from './cli-chat-resume-source'
import { runCliChatResume, useCliChatResumePending } from './cli-chat-resume-run'

export function CliChatResumeMenuItems({
  tab,
  leadingSeparator,
  onComplete
}: {
  tab: Pick<TerminalTab, 'id' | 'worktreeId'>
  leadingSeparator: boolean
  onComplete?: () => void
}): React.JSX.Element | null {
  const t = useTranslate()
  const [source] = useState(() =>
    resolveCliChatResumeSource(useAppStore.getState(), readRuntimeStatuses(), { tab })
  )
  const pending = useCliChatResumePending(source)
  // Radix disables pointer events on disabled items, so a tooltip-less "update" item would only confuse.
  if (!source || source.hostUpdateRequired) {
    return null
  }
  return (
    <>
      {leadingSeparator ? <ContextMenuSeparator /> : null}
      <ContextMenuItem
        onSelect={(event) => {
          event.preventDefault()
          void runCliChatResume(source).finally(() => onComplete?.())
        }}
        disabled={pending}
        aria-busy={pending || undefined}
      >
        <MessagesSquare className="size-3.5" />
        {t('components.tab.bar.SortableTabContextMenu.switchToChatView', 'Continue in chat')}
      </ContextMenuItem>
    </>
  )
}
