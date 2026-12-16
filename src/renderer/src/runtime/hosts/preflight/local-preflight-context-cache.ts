import type { ProjectExecutionRuntimeResolution } from '../../../../../shared/execution-host/project-execution-runtime'

export type LocalPreflightContext =
  | {
      runtimeContextKey?: string
      projectRuntime?: ProjectExecutionRuntimeResolution
    }
  | undefined

// Bound reference-stable selector snapshots as project/runtime IDs churn over a long renderer session.
const PROJECT_RUNTIME_PREFLIGHT_CONTEXT_CACHE_MAX = 2048

// Insertion-order eviction keeps broad-selector cache hits read-only rather than mutating Map on every store write.
const projectRuntimePreflightContextsByKey = new Map<string, NonNullable<LocalPreflightContext>>()

export function getProjectRuntimePreflightContext(
  resolution: ProjectExecutionRuntimeResolution
): NonNullable<LocalPreflightContext> {
  const cacheKey = getProjectRuntimeContextObjectCacheKey(resolution)
  const cached = projectRuntimePreflightContextsByKey.get(cacheKey)
  if (cached) {
    return cached
  }

  // Cache runtime contexts too so adding projectRuntime cannot reintroduce selector identity churn.
  const context = Object.freeze({
    projectRuntime: resolution
  })
  storeCacheEntry(
    projectRuntimePreflightContextsByKey,
    cacheKey,
    context,
    PROJECT_RUNTIME_PREFLIGHT_CONTEXT_CACHE_MAX
  )
  return context
}

function getProjectRuntimeContextObjectCacheKey(
  resolution: ProjectExecutionRuntimeResolution
): string {
  return `${resolution.runtime.cacheKey}:${resolution.runtime.reason}`
}

function storeCacheEntry<T>(
  cache: Map<string, T>,
  key: string,
  value: T,
  maxEntries: number
): void {
  cache.set(key, value)
  if (cache.size > maxEntries) {
    const oldest = cache.keys().next()
    if (!oldest.done) {
      cache.delete(oldest.value)
    }
  }
}
