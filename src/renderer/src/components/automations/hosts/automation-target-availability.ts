import {
  automationHostReselectionMessage,
  type AutomationCapturedOwner
} from './automation-captured-owner'
import type { Automation } from '../../../../../shared/automations/automation-definition'
import { parseExecutionHostId } from '../../../../../shared/execution-host/execution-host'
import {
  setupHostMatchesRunContext,
  repoHostMatchesRunContext
} from './automation-run-context-host-match'
import { evaluateRuntimeCompat } from '../../../../../shared/remote-runtime/protocol/protocol-compat'
import { describeRuntimeCompatBlock } from '@/runtime/hosts/display/runtime-host-copy'
import { translate } from '@/i18n/i18n'
import type { Translate } from '@/i18n/use-translate'
import {
  MIN_COMPATIBLE_RUNTIME_SERVER_VERSION,
  RUNTIME_PROTOCOL_VERSION
} from '../../../../../shared/remote-runtime/protocol/protocol-version'
import type { AutomationHostTarget } from './automation-host-client'
import type { ProjectHostSetup } from '../../../../../shared/project/project-types'
import type { Repo } from '../../../../../shared/repository/repo-types'
import type { RuntimeEnvironmentStatus } from '../../../../../shared/remote-runtime/host-status/runtime-host-status'
import type { Worktree } from '../../../../../shared/worktree/types'

import type { AutomationTargetAvailability } from './automation-target-availability-types'

type AutomationTargetAvailabilityArgs = {
  automation: Automation
  capturedOwner?: AutomationCapturedOwner
  repo: Repo | null | undefined
  workspace: Worktree | null | undefined
  projectHostSetups: readonly ProjectHostSetup[]
  runtimeStatusByEnvironmentId?: ReadonlyMap<string, RuntimeEnvironmentStatus>
  automationHostTarget?: AutomationHostTarget | null
}

export function getAutomationTargetAvailability(
  {
    automation,
    capturedOwner,
    repo,
    workspace,
    projectHostSetups,
    runtimeStatusByEnvironmentId,
    automationHostTarget
  }: AutomationTargetAvailabilityArgs,
  t: Translate = translate
): AutomationTargetAvailability {
  // A bot run needs no project; the host checks the bot itself and refuses a deleted or paused one.
  if (automation.bot) {
    return { canRunNow: true, reason: 'available', message: null }
  }
  const reselection = automationHostReselectionMessage(capturedOwner, t)
  if (reselection) {
    return unavailable('host-reselection', reselection)
  }
  if (!repo) {
    return unavailable('missing-project', 'The target project is no longer available.')
  }

  if (automation.runContext) {
    const parsedHost = parseExecutionHostId(automation.runContext.hostId)
    if (parsedHost?.kind === 'runtime') {
      const runtimeAvailability = getRuntimeAutomationAvailability(
        parsedHost.environmentId,
        runtimeStatusByEnvironmentId,
        t
      )
      if (!runtimeAvailability.canRunNow) {
        return runtimeAvailability
      }
    }
    const runContext = automation.runContext
    const setups = projectHostSetups.filter(
      (candidate) =>
        candidate.id === runContext.projectHostSetupId &&
        candidate.repoId === runContext.repoId &&
        candidate.path === runContext.path &&
        setupHostMatchesRunContext(candidate, runContext.hostId, automationHostTarget)
    )
    const setup = setups.length === 1 ? setups[0] : undefined
    if (!setup) {
      if (projectHostSetups.some((candidate) => candidate.id === runContext.projectHostSetupId)) {
        return unavailable(
          'host-mismatch',
          t(
            'auto.components.automations.automationTargetAvailability.hostMismatch',
            'The saved run host no longer matches this project setup.'
          )
        )
      }
      return unavailable(
        'missing-project-host-setup',
        'Project is not set up on the selected automation host anymore.'
      )
    }
    if (setup.setupState !== 'ready') {
      return unavailable(
        'project-host-setup-not-ready',
        `Project setup on the selected automation host is ${setup.setupState}.`
      )
    }
    // Derived project IDs upgrade repo→git→github; preserve saved targets by stable repoId/path/host instead.
    const setupMatchesContext =
      setup.repoId === automation.runContext.repoId &&
      setup.path === automation.runContext.path &&
      setupHostMatchesRunContext(setup, automation.runContext.hostId, automationHostTarget)
    const repoMatchesContext =
      automation.runContext.repoId === repo.id &&
      automation.runContext.path === repo.path &&
      repoHostMatchesRunContext(repo, automation.runContext.hostId, automationHostTarget)
    if (!setupMatchesContext || !repoMatchesContext) {
      return unavailable(
        'host-mismatch',
        t(
          'auto.components.automations.automationTargetAvailability.hostMismatch',
          'The saved run host no longer matches this project setup.'
        )
      )
    }
  }
  if (automation.workspaceMode === 'existing' && !workspace) {
    return unavailable('missing-workspace', 'The target workspace is no longer available.')
  }

  return { canRunNow: true, reason: 'available', message: null }
}

export function getRuntimeAutomationAvailability(
  environmentId: string,
  runtimeStatusByEnvironmentId: ReadonlyMap<string, RuntimeEnvironmentStatus> | undefined,
  t?: Translate
): AutomationTargetAvailability {
  const entry = runtimeStatusByEnvironmentId?.get(environmentId)
  if (!entry) {
    return unavailable(
      'runtime-checking',
      'Checking the selected remote server before running manually.'
    )
  }
  if (!entry.status) {
    return unavailable(
      'runtime-unavailable',
      'Reconnect this remote server before running manually.'
    )
  }
  if (entry.status.graphStatus !== 'ready') {
    return unavailable(
      'runtime-unavailable',
      'The selected remote server is not ready to run automations yet.'
    )
  }
  const compat = evaluateRuntimeCompat({
    clientProtocolVersion: RUNTIME_PROTOCOL_VERSION,
    minCompatibleServerProtocolVersion: MIN_COMPATIBLE_RUNTIME_SERVER_VERSION,
    serverProtocolVersion: entry.status.runtimeProtocolVersion ?? entry.status.protocolVersion,
    serverMinCompatibleClientProtocolVersion:
      entry.status.minCompatibleRuntimeClientVersion ?? entry.status.minCompatibleMobileVersion
  })
  if (compat.kind === 'blocked') {
    return unavailable('runtime-update-required', describeRuntimeCompatBlock(compat, t))
  }
  return { canRunNow: true, reason: 'available', message: null }
}

function unavailable(
  reason: Exclude<AutomationTargetAvailability['reason'], 'available'>,
  message: string
): AutomationTargetAvailability {
  return { canRunNow: false, reason, message }
}
