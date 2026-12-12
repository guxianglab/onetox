import React, { Suspense } from 'react'
import { lazyWithRetry } from '@/app-shell/startup/lazy-with-retry'
import { useLatchedOpen } from '@/app-shell/root-surfaces/use-latched-open'
import type { TaskPageComposerActionsModel } from './use-task-page-composer-actions'
import { TaskPageFrame } from './Frame'

type TaskDialogProps = { model: TaskPageComposerActionsModel }

const LazyGitLabDialog = lazyWithRetry(
  () =>
    import('./gitlab/Dialog').then((m) => ({
      default: m.TaskPageGitLabDialog
    })),
  { reloadKey: 'task-page-gitlab-dialog' }
)

/** Mounts a lazy dialog on first open and keeps it mounted so Radix exit animations complete. */
function DeferredTaskDialog({
  open,
  Dialog,
  model
}: {
  open: boolean
  Dialog: React.ComponentType<TaskDialogProps>
  model: TaskPageComposerActionsModel
}): React.JSX.Element | null {
  if (!useLatchedOpen(open)) {
    return null
  }
  return (
    <Suspense fallback={null}>
      <Dialog model={model} />
    </Suspense>
  )
}

export function TaskPageSurface({
  model
}: {
  model: TaskPageComposerActionsModel
}): React.JSX.Element {
  return (
    <div
      data-task-page=""
      className="relative flex h-full min-h-0 flex-1 overflow-hidden bg-background text-foreground"
    >
      <TaskPageFrame model={model} />

      <DeferredTaskDialog
        open={model.gitlabDialogItem !== null}
        Dialog={LazyGitLabDialog}
        model={model}
      />
    </div>
  )
}
