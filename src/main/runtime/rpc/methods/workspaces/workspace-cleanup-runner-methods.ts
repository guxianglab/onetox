import {
  WorkspaceCleanupDeleteOldOrcaChatsParams,
  WorkspaceCleanupPreviewParams,
  WorkspaceCleanupReportUnsavedEditorsParams,
  WorkspaceCleanupRunNowParams
} from '../../../../../shared/rpc-contract/workspace-cleanup/workspace-cleanup-runner-params'
import { ensureWorkspaceCleanupRunner } from '../../../../workspaces/cleanup/workspace-cleanup-runner-registry'
import { reportClientUnsavedEditors } from '../../../../workspaces/cleanup/workspace-cleanup-client-unsaved-editors'
import { getProfileUserDataPath } from '../../../../orca-profiles/profile-storage-paths'
import { readOrcaChatHistoryDiskUsage } from '../../../../workspaces/cleanup/chat-history/orca-chat-history-disk-usage'
import { defineMethod, type RpcContext } from '../../core'

/** The cleanup runner of the host that owns the repos; clients merge hosts themselves. */
export const WORKSPACE_CLEANUP_RUNNER_METHODS = [
  defineMethod({
    name: 'workspaceCleanup.preview',
    permission: 'workspace',
    share: 'not-shared',
    params: WorkspaceCleanupPreviewParams,
    handler: async (params, { runtime }) =>
      (await ensureWorkspaceCleanupRunner(runtime)).preview(params.rules, params.repoOverride)
  }),
  defineMethod({
    name: 'workspaceCleanup.runNow',
    permission: 'workspace',
    share: 'not-shared',
    params: WorkspaceCleanupRunNowParams,
    handler: async (params, { runtime }) =>
      (await ensureWorkspaceCleanupRunner(runtime)).runNow(params.trigger ?? 'run-now')
  }),
  defineMethod({
    name: 'workspaceCleanup.report',
    permission: 'workspace',
    share: 'not-shared',
    params: null,
    handler: async (_params, { runtime }) => (await ensureWorkspaceCleanupRunner(runtime)).report()
  }),
  defineMethod({
    name: 'workspaceCleanup.orcaChatHistoryDiskUsage',
    permission: 'workspace',
    share: 'not-shared',
    params: null,
    handler: () => readOrcaChatHistoryDiskUsage(getProfileUserDataPath())
  }),
  defineMethod({
    name: 'workspaceCleanup.oldOrcaChats',
    permission: 'workspace',
    share: 'not-shared',
    params: null,
    handler: async (_params, { runtime }) =>
      (await ensureWorkspaceCleanupRunner(runtime)).oldOrcaChats.preview()
  }),
  defineMethod({
    name: 'workspaceCleanup.deleteOldOrcaChats',
    permission: 'workspace',
    share: 'not-shared',
    params: WorkspaceCleanupDeleteOldOrcaChatsParams,
    handler: async ({ previewId, replyBy }, { runtime }) =>
      (await ensureWorkspaceCleanupRunner(runtime)).oldOrcaChats.delete(previewId, replyBy)
  }),
  defineMethod({
    name: 'workspaceCleanup.reportUnsavedEditors',
    permission: 'workspace',
    share: 'not-shared',
    params: WorkspaceCleanupReportUnsavedEditorsParams,
    handler: (params, { runtime, connectionId, signal }) => {
      // Socket-scoped: without a live connection nothing would clear the report.
      if (!connectionId || signal?.aborted) {
        return { recorded: false }
      }
      reportClientUnsavedEditors(runtime, connectionId, params.reporterId ?? '', params.worktreeIds)
      return { recorded: true }
    }
  })
]
