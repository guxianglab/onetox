import type { CrewFacet } from './crew-changes'
import { createCrewHostDerivation, type CrewHostDerivation } from './crew-host-derivation'
import type { CrewReadDependencies } from './crew-read-dependencies'

export type CrewRebuildTrigger =
  | 'first-subscribe'
  | 'one-shot'
  | 'topology'
  | 'records'
  | 'clock'
  | 'expiry'
  | 'status-identity'
  | 'stale-dispatch'

/** Why a full rebuild runs, from what the read found. */
export function crewRebuildTrigger(
  previous: { now: number } | undefined,
  listening: boolean,
  dirty: ReadonlySet<CrewFacet>,
  now: number,
  cause?: CrewRebuildTrigger
): CrewRebuildTrigger {
  if (!previous) {
    return listening ? 'first-subscribe' : 'one-shot'
  }
  if (cause) {
    return cause
  }
  if (dirty.has('topology')) {
    return 'topology'
  }
  if (dirty.has('records')) {
    return 'records'
  }
  return now < previous.now ? 'clock' : 'expiry'
}

/** Builds hosts for one read model. Rebuild tracing (observability) is gone; `settle` stays for callers. */
export function crewHostBuilder(listeners: () => number) {
  const settle = (): void => {}
  const build = (trigger: CrewRebuildTrigger, deps: CrewReadDependencies): CrewHostDerivation => {
    void trigger
    return createCrewHostDerivation(deps, () => Math.max(32, listeners() * 2))
  }
  return { build, settle }
}
