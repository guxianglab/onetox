import type React from 'react'
import { useTranslate } from '@/i18n/use-translate'
import type { WorkItemSourceSearch } from '../../../new-workspace/source-search/use-work-item-source-search'

export function WorkspaceAttachmentSourceStatus({
  error
}: {
  controller: WorkItemSourceSearch
  error: string | null
}): React.JSX.Element {
  const t = useTranslate()
  const message = error ?? t('workspace.links.inlineSearchHint', 'Select a result to attach it.')
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex min-w-0 items-center gap-2 text-xs text-muted-foreground"
    >
      <span>{message}</span>
    </div>
  )
}
