import { AddRepoHostSelector } from './AddRepoHostSelector'
import type { useAddRepoHostSelection } from './use-add-repo-host-selection'

export function AddRepoHostSelectorSlot({
  hostSelection,
  onManageHosts
}: {
  hostSelection: ReturnType<typeof useAddRepoHostSelection>
  onManageHosts?: () => void
}) {
  return (
    <AddRepoHostSelector
      hosts={hostSelection.hostOptions}
      selectedHostId={hostSelection.displayedHostId}
      open={hostSelection.hostSelectorOpen}
      onOpenChange={hostSelection.setHostSelectorOpen}
      onSelectHost={(hostId) => void hostSelection.handleSelectAddProjectHost(hostId)}
      onConnectHost={(hostId) => void hostSelection.handleConnectAddProjectHost(hostId)}
      onManageHosts={onManageHosts}
    />
  )
}
