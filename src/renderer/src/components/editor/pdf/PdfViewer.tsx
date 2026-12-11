import type { JSX } from 'react'
import { useTranslate } from '@/i18n/use-translate'
import type { ViewerFocusPane } from '../commands/use-viewer-pending-focus'

type PdfViewerProps = {
  /** Base64 bytes, for git blobs, diffs and the web client. */
  content: string
  /** An orca-media URL pdf.js reads by range; wins over `content`. */
  src?: string
  /** The file's size, which pdf.js needs to read `src` by range. */
  byteSize?: number
  filePath: string
  preferenceKey?: string | null
  scrollCacheKey?: string | null
  editFileId?: string | null
  focusPane?: ViewerFocusPane | null
}

export default function PdfViewer({ filePath }: PdfViewerProps): JSX.Element {
  const t = useTranslate()
  const filename = filePath.split(/[/\\]/).pop() || filePath
  return (
    <div className="flex h-full flex-col items-center justify-center gap-2 p-6 text-center text-sm text-muted-foreground">
      <p className="font-medium text-foreground">{filename}</p>
      <p>
        {t('editor.pdfPreviewUnavailable', 'Built-in PDF preview is disabled in this edition.')}
      </p>
    </div>
  )
}
