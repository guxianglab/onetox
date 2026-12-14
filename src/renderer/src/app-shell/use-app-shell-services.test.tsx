// The shell services mount must wire the workspace session state into the background
// hosted-review refresh (GitLab MR / Gitea PR auto-refresh), per the review acceptance.
// @vitest-environment happy-dom
import { act, cleanup, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const { refreshArgs } = vi.hoisted(() => {
  const refreshArgs: { enabled: boolean }[] = []
  return { refreshArgs }
})

vi.mock('../store/slices/hosted-review/refresh/use-visible-hosted-review-refresh', () => ({
  useVisibleHostedReviewRefresh: (args: { enabled: boolean }) => {
    refreshArgs.push({ ...args })
  }
}))
vi.mock('../components/editor/model-lifetime/retention/useClosedEditorTabCleanup', () => ({
  useClosedEditorTabCleanup: () => undefined
}))
vi.mock('../hooks/useIpcEvents', () => ({ useIpcEvents: () => undefined }))
vi.mock('../attention/useReadOnScreenAttention', () => ({
  useReadOnScreenAttention: () => undefined
}))
vi.mock('../hooks/clipboard/menu/useAppMenuPaste', () => ({ useAppMenuPaste: () => undefined }))
vi.mock('../hooks/app-commands/useAppMenuSelectionActions', () => ({
  useAppMenuSelectionActions: () => undefined
}))
vi.mock('../hooks/text-input/paste/useLargeTextControlPaste', () => ({
  useLargeTextControlPaste: () => undefined
}))
vi.mock('../hooks/clipboard/primary-selection/usePrimarySelectionPaste', () => ({
  resolvePrimarySelectionMiddleClickPaste: () => false,
  usePrimarySelectionPaste: () => undefined
}))
vi.mock('./useRadixBodyPointerEventsRecovery', () => ({
  useRadixBodyPointerEventsRecovery: () => undefined
}))
vi.mock('../components/terminal-pane/clipboard/osc52-clipboard-default-on-notice', () => ({
  useOsc52ClipboardDefaultOnNotice: () => undefined
}))
vi.mock('../components/terminal-pane/appearance/windows-terminal-font-weight-notice', () => ({
  useWindowsTerminalFontWeightNotice: () => undefined
}))
vi.mock(
  '../components/terminal-pane/attention-deprecation/terminal-attention-deprecation-notice',
  () => ({
    useTerminalAttentionDeprecationNotice: () => undefined
  })
)
vi.mock(
  '../runtime/local-structured-session-tabs-sync/use-local-structured-session-tabs-sync',
  () => ({
    useLocalStructuredSessionTabsSync: () => undefined
  })
)
vi.mock('../runtime/teammate-view/teammate-view-lifetime', () => ({
  useTeammateViewLifetime: () => undefined
}))
vi.mock('../runtime/native-chat/agent-catalogs/host-structured-agents-sync', () => ({
  useHostStructuredAgentsSync: () => undefined
}))
vi.mock('../runtime/native-chat/naming/legacy-chat-rename-migration', () => ({
  useLegacyChatRenameMigration: () => undefined
}))
vi.mock('../runtime/native-chat/model-catalogs/host-model-catalog-snapshots-sync', () => ({
  useHostModelCatalogSnapshotsSync: () => undefined
}))
vi.mock('../runtime/hosts/connections/use-remote-runtime-recovery-triggers', () => ({
  useRemoteRuntimeRecoveryTriggers: () => undefined
}))
vi.mock('../components/terminal-pane/appearance/use-terminal-viewer-color-publication', () => ({
  useTerminalViewerColorPublication: () => undefined
}))
vi.mock('../components/settings/browser/browser-user-agent-migration-notice', () => ({
  useBrowserIdentityMigrationNotice: () => undefined
}))
vi.mock('../components/browser-pane/navigate/browser-client-hosted-download-notices', () => ({
  useBrowserClientHostedDownloadNotices: () => undefined
}))
vi.mock('./storage/use-profile-state-save-delay-notice', () => ({
  useProfileStateSaveDelayNotice: () => undefined
}))
vi.mock('../components/bots/bot-home-tab-placement', () => ({
  useBotHomeTabPlacement: () => undefined
}))
vi.mock('../runtime/workspace-cleanup/unsaved-editor-host-report', () => ({
  useUnsavedEditorHostReport: () => undefined
}))

import { useAppStore } from '../store'
import { useAppShellServices } from './use-app-shell-services'

describe('useAppShellServices', () => {
  beforeEach(() => {
    refreshArgs.length = 0
    useAppStore.setState({ workspaceSessionReady: false })
  })
  afterEach(cleanup)

  it('enables the visible hosted-review refresh once the workspace session is ready', () => {
    renderHook(() => useAppShellServices())
    expect(refreshArgs.every((args) => args.enabled === false)).toBe(true)
    act(() => {
      useAppStore.setState({ workspaceSessionReady: true })
    })
    expect(refreshArgs.at(-1)?.enabled).toBe(true)
    expect(refreshArgs.some((args) => args.enabled)).toBe(true)
  })
})
