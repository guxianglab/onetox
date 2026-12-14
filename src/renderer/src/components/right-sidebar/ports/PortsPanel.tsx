import React from 'react'
import { Server } from 'lucide-react'
import { useAppStore } from '@/store/index'
import { useActiveWorktree } from '@/store/workspaces/selection/use-selected-worktree'
import { useTranslate } from '@/i18n/use-translate'
import { LocalWorkspacePortsPanel } from './local-workspace-ports-panel'
import { getPortsPanelOwnerKey, portsPanelHostForOwnerKey } from './ports-panel-host'

export default function PortsPanel({ isVisible }: { isVisible: boolean }): React.JSX.Element {
  const t = useTranslate()
  const activeWorktree = useActiveWorktree()
  const workspaceId = activeWorktree?.id ?? null
  const ownerKey = useAppStore((state) => getPortsPanelOwnerKey(state, workspaceId))
  const host = portsPanelHostForOwnerKey(ownerKey)

  if (!workspaceId) {
    return <LocalWorkspacePortsPanel isVisible={isVisible} runtimeTarget={null} />
  }
  if (host.kind !== 'endpoint') {
    return (
      <div className="flex flex-col items-center justify-center h-full px-4 text-center text-muted-foreground">
        <Server size={32} className="mb-3 opacity-50" />
        <p className="text-sm">
          {t('auto.components.right.sidebar.PortsPanel.153d3a8026', 'Workspace host unknown')}
        </p>
      </div>
    )
  }
  return <LocalWorkspacePortsPanel isVisible={isVisible} runtimeTarget={host.target} />
}
