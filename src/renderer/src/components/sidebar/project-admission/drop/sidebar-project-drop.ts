import type { GlobalSettings } from '../../../../../../shared/settings/global-settings-types'
import { translate } from '@/i18n/i18n'
import type { Translate } from '@/i18n/use-translate'

export type SidebarProjectDropPathResolution =
  | { status: 'ready'; path: string }
  | { status: 'empty' }
  | { status: 'multiple'; count: number }

export type SidebarProjectDropAffordance =
  | { visible: false }
  | { visible: true; tone: 'ready' | 'blocked' | 'busy'; label: string; description: string }

export function resolveSidebarProjectDropPath(
  paths: readonly string[]
): SidebarProjectDropPathResolution {
  const usablePaths = paths.filter((path) => path.length > 0)
  if (usablePaths.length === 0) {
    return { status: 'empty' }
  }
  if (usablePaths.length > 1) {
    return { status: 'multiple', count: usablePaths.length }
  }
  return { status: 'ready', path: usablePaths[0] }
}

/** The focused server, which still refuses drops it cannot own; null when this computer is focused. */
export function getFocusedDropRuntimeId(
  settings: Pick<GlobalSettings, 'activeRuntimeEnvironmentId'> | null | undefined
): string | null {
  return settings?.activeRuntimeEnvironmentId?.trim() || null
}

export type SidebarProjectDropRoute =
  | { kind: 'local'; path: string }
  | { kind: 'runtime-focused' }

export function routeSidebarProjectDrop(args: {
  path: string
  focusedRuntimeId: string | null
}): SidebarProjectDropRoute {
  if (!args.focusedRuntimeId) {
    return { kind: 'local', path: args.path }
  }
  return { kind: 'runtime-focused' }
}

/** A focused server refuses drops: its folders are reached through Add Project, not this client. */
export function isSidebarProjectDropRefusedByFocus(focusedRuntimeId: string | null): boolean {
  return focusedRuntimeId !== null
}

export function getSidebarProjectDropAffordance(
  args: {
    isDragOver: boolean
    isHandlingDrop: boolean
    remoteRuntimeActive: boolean
  },
  t: Translate = translate
): SidebarProjectDropAffordance {
  if (!args.isDragOver && !args.isHandlingDrop) {
    return { visible: false }
  }
  if (args.isHandlingDrop) {
    return {
      visible: true,
      tone: 'busy',
      label: t('auto.components.sidebar.sidebar.project.drop.18d3cf40e9', 'Checking folder'),
      description: t(
        'auto.components.sidebar.sidebar.project.drop.d0f8943f8b',
        'Preparing the project add flow'
      )
    }
  }
  if (args.remoteRuntimeActive) {
    return {
      visible: true,
      tone: 'blocked',
      label: t('auto.components.sidebar.sidebar.project.drop.e344666fb8', 'Server runtime active'),
      description: t(
        'auto.components.sidebar.sidebar.project.drop.740e8d0d46',
        'Use Add Project for host paths'
      )
    }
  }
  return {
    visible: true,
    tone: 'ready',
    label: t(
      'auto.components.sidebar.sidebar.project.drop.ffc769ca29',
      'Drop folder to add project'
    ),
    description: t(
      'auto.components.sidebar.sidebar.project.drop.669e12dd97',
      'Local folders and Git repositories'
    )
  }
}
