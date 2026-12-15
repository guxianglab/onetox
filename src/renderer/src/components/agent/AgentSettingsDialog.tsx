import { useAppStateValue } from '@/store/retained-views/app-state-view'
import React, { Suspense, useCallback } from 'react'
import { lazyWithRetry as lazy } from '@/app-shell/startup/lazy-with-retry'
import { useAppStore } from '@/store/index'
import { restoreAgentSettingsInvoker } from './restore-agent-settings-invoker'

export { restoreAgentSettingsInvoker }
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import { useTranslate } from '@/i18n/use-translate'
import { resolveSettingsHostScope } from '@/components/settings/host-scope/settings-host-scope'
import type { RuntimeClientTarget } from '../../../../shared/remote-runtime/host-catalog/runtime-client-target'

const AgentsPane = lazy(() =>
  import('@/components/settings/agents/AgentsPane').then((module) => ({
    default: module.AgentsPane
  }))
)

type AgentSettingsDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  hostTarget?: RuntimeClientTarget
  onCloseAutoFocus?: React.ComponentProps<typeof DialogContent>['onCloseAutoFocus']
}

export default function AgentSettingsDialog({
  open,
  onOpenChange,
  hostTarget,
  onCloseAutoFocus
}: AgentSettingsDialogProps): React.JSX.Element | null {
  const t = useTranslate()
  const settings = useAppStateValue((s) => s.settings)
  const updateSettings = useCallback(
    (...args: Parameters<ReturnType<typeof useAppStore.getState>['updateSettings']>) =>
      useAppStore.getState().updateSettings(...args),
    []
  )
  const runtimeEnvironments = useAppStateValue((s) => s.runtimeEnvironments)
  const runtimeEnvironmentCatalogHydrated = useAppStateValue(
    (s) => s.runtimeEnvironmentCatalogHydrated
  )

  if (!settings) {
    return null
  }
  // Why: no picker here; the pane scopes to the caller's host or the default host.
  const hostScope = resolveSettingsHostScope({
    choice: hostTarget ?? null,
    defaultEnvironmentId: settings.activeRuntimeEnvironmentId,
    savedEnvironmentIds: runtimeEnvironments.map((environment) => environment.id),
    catalogHydrated: runtimeEnvironmentCatalogHydrated
  })

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {/* Allow name/pills/actions to fit; the agent list owns bounded height and scrolling. */}
      <DialogContent className="sm:max-w-2xl" onCloseAutoFocus={onCloseAutoFocus}>
        <DialogHeader>
          <DialogTitle className="text-sm">
            {t('auto.components.agent.AgentSettingsDialog.fc0268e4ed', 'Agents')}
          </DialogTitle>
          <DialogDescription className="text-xs">
            {t(
              'auto.components.agent.AgentSettingsDialog.50cdb57c03',
              'Manage AI agents, set a default, and customize commands.'
            )}
          </DialogDescription>
        </DialogHeader>
        <div className="scrollbar-sleek -mr-2 max-h-[70vh] overflow-y-auto pr-2">
          {open ? (
            <Suspense fallback={null}>
              <AgentsPane
                settings={settings}
                updateSettings={updateSettings}
                hostScope={hostScope}
              />
            </Suspense>
          ) : null}
        </div>
      </DialogContent>
    </Dialog>
  )
}
