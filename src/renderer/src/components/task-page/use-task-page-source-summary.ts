import type { TaskPageSourceAvailabilityPreludeModel } from './use-task-page-source-availability'
import { useMemo } from 'react'
import type { TaskProvider } from '../../../../shared/work-items/task-providers'
import type {
  TaskSourceAvailabilityNotice,
  TaskSourceHostAvailability
} from './source-selection/task-source-context-summary'
import type { TaskSourceContext } from '../../../../shared/work-items/task-source-context'
import { getTaskSourceHostAvailabilityForHost } from './task-page-source-context'
import { getTaskPageRepoSourceContext } from '../../lib/work-items/task-repo-source-context'
import { getRepoBackedProviderAvailability } from '@/components/task-page/source-selection/task-source-provider-availability'
import {
  getTaskSourceAvailabilityNotice,
  getTaskSourceContextSummary
} from './source-selection/task-source-context-summary'
export function useTaskPageSourceSummary(model: TaskPageSourceAvailabilityPreludeModel) {
  const {
    preflightStatus,
    preflightStatusChecked,
    preflightStatusCurrent,
    preflightDescribesDesktop,
    selectedRepos,
    sourceOptions,
    taskSource,
    runtimePreflightStatusByHostId,
    taskSourceRepoContexts,
    hostRegistryById,
    hostLabelById,
    taskSourceHostAvailability
  } = model
  const taskSourceAvailabilityNoticeByProvider = useMemo<
    Partial<Record<TaskProvider, TaskSourceAvailabilityNotice>>
  >(() => {
    const availabilityForContexts = (
      provider: Extract<TaskProvider, 'gitlab'>,
      contexts: readonly TaskSourceContext[]
    ): TaskSourceHostAvailability[] => [
      ...contexts.flatMap((context) => {
        const host = hostRegistryById.get(context.hostId)
        const availability = getTaskSourceHostAvailabilityForHost(host, context.hostId)
        return availability ? [availability] : []
      }),
      ...getRepoBackedProviderAvailability({
        provider,
        contexts,
        preflightStatus,
        preflightReady:
          preflightStatusCurrent && preflightStatusChecked && preflightDescribesDesktop,
        runtimePreflightStatusByHostId
      })
    ]
    const labelFor = (provider: TaskProvider): string =>
      sourceOptions.find((source) => source.id === provider)?.label ?? provider
    return {
      gitlab:
        getTaskSourceAvailabilityNotice({
          providerLabel: labelFor('gitlab'),
          sourceCount: selectedRepos.length,
          hostLabelById,
          hostAvailability: availabilityForContexts(
            'gitlab',
            selectedRepos
              .map((repo) => getTaskPageRepoSourceContext(repo, 'gitlab'))
              .filter((context): context is TaskSourceContext => context !== null)
          )
        }) ?? undefined
    }
  }, [
    hostRegistryById,
    hostLabelById,
    preflightStatus,
    preflightStatusChecked,
    preflightStatusCurrent,
    preflightDescribesDesktop,
    runtimePreflightStatusByHostId,
    selectedRepos,
    sourceOptions
  ])
  const taskSourceAvailabilityNotice = useMemo(() => {
    const providerLabel =
      sourceOptions.find((source) => source.id === taskSource)?.label ?? taskSource
    return getTaskSourceAvailabilityNotice({
      providerLabel,
      sourceCount: Math.max(1, taskSourceRepoContexts.length),
      hostAvailability: taskSourceHostAvailability,
      hostLabelById
    })
  }, [
    hostLabelById,
    sourceOptions,
    taskSource,
    taskSourceHostAvailability,
    taskSourceRepoContexts.length
  ])
  const taskSourceContextSummary = useMemo(
    () =>
      getTaskSourceContextSummary({
        providerLabel: sourceOptions.find((source) => source.id === 'gitlab')?.label ?? 'GitLab',
        repoContexts: taskSourceRepoContexts,
        repoIdentities: selectedRepos.map(
          (repo) => getTaskPageRepoSourceContext(repo, 'gitlab')?.providerIdentity ?? null
        ),
        hostAvailability: taskSourceHostAvailability,
        hostLabelById,
        selectedRepoCount: selectedRepos.length
      }),
    [
      hostLabelById,
      selectedRepos,
      sourceOptions,
      taskSourceHostAvailability,
      taskSourceRepoContexts
    ]
  )
  const nextModel = model as typeof model & {
    taskSourceAvailabilityNoticeByProvider: typeof taskSourceAvailabilityNoticeByProvider
    taskSourceAvailabilityNotice: typeof taskSourceAvailabilityNotice
    taskSourceContextSummary: typeof taskSourceContextSummary
  }
  nextModel.taskSourceAvailabilityNoticeByProvider = taskSourceAvailabilityNoticeByProvider
  nextModel.taskSourceAvailabilityNotice = taskSourceAvailabilityNotice
  nextModel.taskSourceContextSummary = taskSourceContextSummary
  return nextModel
}
export type TaskPageSourceSummaryModel = ReturnType<typeof useTaskPageSourceSummary>
