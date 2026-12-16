import type { Automation } from '../../../shared/automations/automation-definition'
import type { SshTarget } from '../../../shared/remote-runtime/ssh/ssh-types'
import type { Store } from '../../persistence/loading-store/store'

export const ORCAD_FENCED_AUTOMATION = "This automation now runs on its SSH host's OneTox server."

export function isOrcadFencedAutomation(
  _store: Partial<Store>,
  _automation: Pick<Automation, 'id' | 'executionTargetType' | 'executionTargetId'>,
  _userDataPath?: () => string
): boolean {
  return false
}

export function managedOrcadHostOf(
  _store: Partial<Store>,
  _automation: Pick<Automation, 'id' | 'executionTargetType' | 'executionTargetId'>
): SshTarget | null {
  return null
}

type SshLandingRow = Pick<Automation, 'executionTargetType' | 'executionTargetId'>
type SshLandingPin = { targetId: string } | null | undefined

export function refuseManagedOrcadHost(
  _state: { sshTargets?: readonly SshTarget[] },
  _row: SshLandingRow,
  _pin: SshLandingPin,
  _previousRow?: SshLandingRow,
  _previousPin?: SshLandingPin
): void {}
