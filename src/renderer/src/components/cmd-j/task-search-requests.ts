import { useAppStore } from '@/store'
import { gitLabApiFor } from '@/runtime/repository-gitlab/gitlab-owner-api'
import {
  getRepoExecutionHostId,
  type ExecutionHostId
} from '../../../../shared/execution-host/execution-host'
import {
  normalizeVisibleTaskProviders,
  type TaskProvider
} from '../../../../shared/work-items/task-providers'
import type { Repo } from '../../../../shared/repository/repo-types'
import type { GlobalSettings } from '../../../../shared/settings/global-settings-types'
import type { PaletteFilterState } from './palette-filter'
import { getTaskEligibleRepos } from '../../../../shared/work-items/task-repo-selection'
import { getRepoBackedProviderAvailability } from '../task-page/source-selection/task-source-provider-availability'
import { getTaskPageRepoSourceContext } from '../../lib/work-items/task-repo-source-context'
import { makeCmdJTaskSearchResult, type CmdJTaskSearchResult } from './task-search-results'

const RESULT_LIMIT = 12
export type CmdJTaskSearchRequest = {
  id: string
  provider: TaskProvider
  hostId: ExecutionHostId
  hostLabel: string
  run: () => Promise<CmdJTaskSearchResult[]>
}

export function createCmdJTaskSearchRequests(args: {
  query: string
  repos: readonly Repo[]
  settings: GlobalSettings | null
  filter: PaletteFilterState
  hostLabels: ReadonlyMap<string, string>
  signal: AbortSignal
}): CmdJTaskSearchRequest[] {
  const { query, settings, filter, signal, hostLabels } = args
  const state = useAppStore.getState()
  const providers = normalizeVisibleTaskProviders(settings?.visibleTaskProviders)
  const requests: CmdJTaskSearchRequest[] = []
  const eligibleRepos = args.repos.filter(
    (repo) =>
      (!filter.repoIds.length || filter.repoIds.includes(repo.id)) &&
      (!filter.hostIds.length || filter.hostIds.includes(getRepoExecutionHostId(repo)))
  )
  for (const repo of getTaskEligibleRepos(eligibleRepos)) {
    const provider = 'gitlab'
    if (!providers.includes(provider)) {
      continue
    }
    const source = getTaskPageRepoSourceContext(repo, provider)
    if (!source) {
      continue
    }
    if (
      getRepoBackedProviderAvailability({
        provider,
        contexts: [source],
        preflightStatus: state.preflightStatus,
        preflightReady: source.hostId === 'local' && state.preflightStatusChecked
      }).length
    ) {
      continue
    }
    const hostLabel = hostLabels.get(source.hostId) ?? source.hostId
    requests.push({
      id: `${provider}:${source.hostId}:${repo.id}`,
      provider,
      hostId: source.hostId,
      hostLabel,
      run: async () => {
        if (signal.aborted) {
          return []
        }
        const result = await gitLabApiFor({
          repoPath: repo.path,
          repoId: repo.id,
          sourceContext: source,
          repoOwnerExecutionHostId: getRepoExecutionHostId(repo)
        }).listWorkItems({
          repoPath: repo.path,
          repoId: repo.id,
          sourceContext: source,
          state: 'opened',
          page: 1,
          perPage: RESULT_LIMIT,
          query
        })
        if (result.error?.type === 'not_found') {
          return []
        }
        if (result.error && result.items.length === 0) {
          throw new Error(result.error.message)
        }
        return result.items
          .filter((issue) => issue.type === 'issue' && issue.state === 'opened')
          .map((issue) => {
            const item = { ...issue, repoId: repo.id }
            const itemSource =
              getTaskPageRepoSourceContext(repo, provider, issue.projectRef) ?? source
            return makeCmdJTaskSearchResult(
              { provider, issue: item },
              itemSource,
              repo.id,
              hostLabel
            )
          })
      }
    })
  }
  return requests
}
