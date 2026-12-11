import type { JSX, ReactNode } from 'react'
import type { FeatureWallOpenSourceTelemetry } from '../../../../shared/telemetry/schemas/telemetry-property-schemas'
import type { FeatureWallTourDepthSummary } from '../../../../shared/feature-education/explore/feature-wall-tour-depth'

type FeatureWallTourSurfaceProps = {
  isOpen: boolean
  source: FeatureWallOpenSourceTelemetry
  onDone: (markSuccessfulExit?: () => void) => boolean | void | Promise<boolean | void>
  className?: string
  panelClassName?: string
  doneLabel?: string
  footerText?: string | null
  enableKeyboardShortcut?: boolean
  compactRail?: boolean
  detachedFooter?: boolean
  leadingFooterContent?: ReactNode
  onTourDepthSummaryChange?: (summary: FeatureWallTourDepthSummary) => void
}

export function FeatureWallTourSurface(_props: FeatureWallTourSurfaceProps): JSX.Element | null {
  return null
}
