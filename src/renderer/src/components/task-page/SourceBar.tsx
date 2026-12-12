import type { TaskPageComposerActionsModel } from './use-task-page-composer-actions'
import { Tooltip, TooltipTrigger, TooltipContent } from '@/components/ui/tooltip'
import { useTranslate } from '@/i18n/use-translate'
import { toast } from 'sonner'
import { cn } from '@/lib/class-names'
export function TaskPageSourceBar({
  model
}: {
  model: TaskPageComposerActionsModel
}): React.JSX.Element | null {
  const t = useTranslate()
  const {
    openTaskPage,
    updateSettings,
    visibleSourceOptions,
    taskSource,
    taskSourceAvailabilityNoticeByProvider,
    taskSourceManuallyChangedRef
  } = model
  return (
    <div
      className="flex shrink-0 items-center rounded-md border border-border p-0.5"
      data-contextual-tour-target="tasks-source-filters"
    >
      {visibleSourceOptions.map((source) => {
        const active = taskSource === source.id
        const sourceAvailabilityNotice = taskSourceAvailabilityNoticeByProvider[source.id] ?? null
        const sourceDisabled = source.disabled || sourceAvailabilityNotice?.blocking
        return (
          <Tooltip key={source.id}>
            <TooltipTrigger asChild>
              <button
                type="button"
                disabled={sourceDisabled}
                onClick={() => {
                  if (sourceAvailabilityNotice?.blocking) {
                    return
                  }
                  taskSourceManuallyChangedRef.current = true
                  openTaskPage(
                    {
                      taskSource: source.id
                    },
                    {
                      recordTasksInteraction: false
                    }
                  )
                  void updateSettings({
                    defaultTaskSource: source.id
                  }).catch(() => {
                    toast.error(
                      t(
                        'auto.components.TaskPage.609532fae7',
                        'Failed to save default task source.'
                      )
                    )
                  })
                }}
                data-task-source={source.id}
                aria-label={sourceAvailabilityNotice?.label ?? source.label}
                aria-pressed={active}
                className={cn(
                  'flex size-6 items-center justify-center rounded-sm transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                  active
                    ? 'bg-muted text-foreground'
                    : 'text-muted-foreground hover:bg-accent hover:text-foreground',
                  sourceDisabled && 'cursor-not-allowed opacity-55'
                )}
              >
                <source.Icon className="size-3.5" />
              </button>
            </TooltipTrigger>
            <TooltipContent side="bottom" sideOffset={6}>
              {sourceAvailabilityNotice?.label ?? source.label}
            </TooltipContent>
          </Tooltip>
        )
      })}
    </div>
  )
}
