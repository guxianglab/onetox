import { getDeepSeekBuildTitleStatus } from './providers/dsb-terminal-title'
import { mcodeTitleStatus } from './providers/mcode-terminal-title'
import { isJcodeIdentityTerminalTitle } from './providers/jcode-terminal-title'
import {
  QUARTER_CIRCLE_SPINNER_RE,
  containsAgentSpinnerGlyph,
  containsQuarterCircleSpinner
} from './agent-title-glyphs'
import {
  STRONG_IDLE_KEYWORDS_RE,
  STRONG_PERMISSION_KEYWORDS_RE,
  STRONG_WORKING_KEYWORDS_RE,
  containsLegacyAgentName,
  type AgentStatus
} from './agent-title-core'
import { isOpenCodeNativeTitle } from './providers/opencode-terminal-title'
import { getWrapperTitleSegments } from './terminal-title-wrapper-segments'
import { memoizeTitleClassification } from './terminal-title-classification-memo'

/** Where a working agent settled: at rest, or on a prompt that needs the user. */
export type AgentIdleStatus = Exclude<AgentStatus, 'working'>

/** Explicit OSC 7501 activity outranks glyphs; classify titles only without a program report. */
export function createAgentStatusTracker(
  onBecameIdle?: (
    title: string,
    meta: { status: AgentIdleStatus; staleWorkingTitleClear?: true }
  ) => void,
  onBecameWorking?: () => void,
  onAgentExited?: () => void,
  initialTitle?: string
): {
  /** `staleWorkingTitleClear`: the title came from the stale-working timer, so its idle edge is not a completion. */
  handleTitle: (title: string, staleWorkingTitleClear?: true) => void
  handleProgramActivity: (activity: AgentStatus | null) => void
  /** Adopt replayed activity without edges, as replayed titles move no status. */
  seedProgramActivity: (activity: AgentStatus | null) => void
  seedTitle: (title: string) => void
  restoreLastExit: (confirmedStatus?: AgentStatus) => AgentStatus | null
  /** The agent's end was proven elsewhere: no status stands, and no edge fires. */
  forgetStatus: () => void
  reset: () => void
} {
  // Restore a silent baseline so hidden agents can still emit their later idle transition.
  let lastStatus: AgentStatus | null =
    initialTitle !== undefined ? detectAgentStatusFromTitle(initialTitle) : null
  let restorableExitStatus: AgentStatus | null = null
  let programActivity: AgentStatus | null = null
  let lastTitle = initialTitle ?? ''

  function transition(newStatus: AgentStatus | null, title: string, staleClear?: true): void {
    if (newStatus !== null) {
      restorableExitStatus = null
    }
    if (lastStatus === 'working' && newStatus !== null && newStatus !== 'working') {
      onBecameIdle?.(
        title,
        staleClear ? { status: newStatus, staleWorkingTitleClear: true } : { status: newStatus }
      )
    }
    if (lastStatus !== 'working' && newStatus === 'working') {
      onBecameWorking?.()
    }
    // A shell title after idle/permission proves exit; during work it may be transient.
    if (lastStatus !== null && lastStatus !== 'working' && newStatus === null) {
      restorableExitStatus = lastStatus
      lastStatus = null
      onAgentExited?.()
    }
    if (newStatus !== null) {
      lastStatus = newStatus
    }
  }

  return {
    handleTitle(title: string, staleClear?: true): void {
      lastTitle = title
      transition(programActivity ?? detectAgentStatusFromTitle(title), title, staleClear)
    },
    handleProgramActivity(activity: AgentStatus | null): void {
      programActivity = activity
      // Why no transition on null: the program stopped reporting, so the next title decides.
      if (activity !== null) {
        transition(activity, lastTitle)
      }
    },
    seedProgramActivity(activity: AgentStatus | null): void {
      programActivity = activity
      // The restored state is the baseline later live edges compare against.
      if (activity !== null) {
        lastStatus = activity
        restorableExitStatus = null
      }
    },
    seedTitle(title: string): void {
      lastTitle = title
      lastStatus = programActivity ?? detectAgentStatusFromTitle(title)
      restorableExitStatus = null
    },
    restoreLastExit(confirmedStatus?: AgentStatus): AgentStatus | null {
      const restoredStatus = confirmedStatus ?? (lastStatus === null ? restorableExitStatus : null)
      if (restoredStatus !== null) {
        lastStatus = restoredStatus
      }
      restorableExitStatus = null
      return restoredStatus
    },
    forgetStatus(): void {
      lastStatus = null
      restorableExitStatus = null
    },
    reset(): void {
      lastStatus = null
      restorableExitStatus = null
      programActivity = null
      lastTitle = ''
    }
  }
}

/**
 * Remaining agents keep the raw terminal title. Deleted-agent glyph stamps are gone.
 */
export function normalizeTerminalTitle(title: string): string {
  return title
}

function hasPermissionTitleSegment(title: string): boolean {
  return getWrapperTitleSegments(title).some(
    (segment) =>
      containsLegacyAgentName(segment) && STRONG_PERMISSION_KEYWORDS_RE.test(segment)
  )
}

function computeAgentStatusFromTitle(title: string): AgentStatus | null {
  const providerStatus = getDeepSeekBuildTitleStatus(title) ?? mcodeTitleStatus(title)
  if (providerStatus) {
    return providerStatus
  }
  if (!title) {
    return null
  }

  if (isOpenCodeNativeTitle(title)) {
    return containsAgentSpinnerGlyph(title) ? 'working' : 'idle'
  }

  // Activity comes from jcodePaneTitleStatus; the identity alone says Jcode is at rest.
  if (isJcodeIdentityTerminalTitle(title)) {
    return 'idle'
  }
  if (containsAgentSpinnerGlyph(title)) {
    return 'working'
  }
  if (!containsLegacyAgentName(title)) {
    return null
  }
  if (hasPermissionTitleSegment(title)) {
    return 'permission'
  }
  // Why: boundary-aware regexes avoid cwd/path and substring false positives.
  if (STRONG_IDLE_KEYWORDS_RE.test(title)) {
    return 'idle'
  }
  if (STRONG_WORKING_KEYWORDS_RE.test(title)) {
    return 'working'
  }
  if (title.startsWith('. ')) {
    return 'working'
  }
  if (title.startsWith('* ')) {
    return 'idle'
  }

  return 'idle'
}

/** Memoize by unchanged title so sidebar/tab selector reads skip repeated parsing. */
export const detectAgentStatusFromTitle: (title: string) => AgentStatus | null =
  memoizeTitleClassification(computeAgentStatusFromTitle)

/** Quarter-circle-only titles prove activity, not ownership; pane writers need independent evidence (STA-4028, #13925). */
export function isQuarterCircleSpinnerOnlyAgentTitle(title: string | null | undefined): boolean {
  if (!title || !containsQuarterCircleSpinner(title)) {
    return false
  }
  return detectAgentStatusFromTitle(title.replace(QUARTER_CIRCLE_SPINNER_RE, '').trim()) === null
}
