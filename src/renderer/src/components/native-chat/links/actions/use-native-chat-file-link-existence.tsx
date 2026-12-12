import { useContext, useEffect, useMemo, useRef, useSyncExternalStore } from 'react'
import { useAppStore } from '@/store'
import { useRuntimeHostStatusSelector } from '@/store/slices/runtime-status/views/use-runtime-status-view'
import { getConnectionIdFromState } from '@/lib/workspace/ownership/connection-owner-resolution'
import {
  getRuntimeEnvironmentRevision,
  onRuntimeEnvironmentRevisionsChanged
} from '@/runtime/rpc/environment-revisions/runtime-environment-revision'
import type { FileLinkExists } from '../../../../../../shared/native-chat/file-access/native-chat-file-link-tree'
import { useNativeChatFileLinkContext } from './use-native-chat-file-link-context'
import {
  createNativeChatFileLinkExistence,
  NativeChatFileLinkExistenceContext
} from './native-chat-file-link-existence'
import type { NativeChatFileLinkExistence } from '../../../../../../shared/native-chat/file-access/native-chat-file-link-existence'
import { createNativeChatFileLinkHooks } from '../../../../../../shared/native-chat/file-access/native-chat-file-link-hooks'

const { useNativeChatFileLinkExistsFrom, useRecheckNativeChatFileLinksWhenSettled } =
  createNativeChatFileLinkHooks({ useEffect, useMemo, useRef, useSyncExternalStore })
// A caller that owns the transcript's existence, rather than sitting under it, rechecks through this.
export { useRecheckNativeChatFileLinksWhenSettled }

type FileLinkHostEpoch = {
  /** Changes when the runtime host answers again or is paired again. */
  runtime: string
}

function useFileLinkHostEpoch(runtimeEnvironmentId: string | null): FileLinkHostEpoch {
  const runtimeStatus = useRuntimeHostStatusSelector(runtimeEnvironmentId, (status) =>
    status ? `${status.connectionGeneration ?? 0}:${status.hostContactEpoch ?? 0}` : ''
  )
  const pairing = useSyncExternalStore(onRuntimeEnvironmentRevisionsChanged, () =>
    runtimeEnvironmentId ? getRuntimeEnvironmentRevision(runtimeEnvironmentId) : undefined
  )
  return { runtime: `${runtimeStatus}|${pairing ?? ''}` }
}

function useRecheckWhenHostReturns(
  existence: NativeChatFileLinkExistence | null,
  { runtime }: FileLinkHostEpoch
): void {
  const seen = useRef<{
    existence: NativeChatFileLinkExistence | null
    runtime: string
  } | null>(null)
  useEffect(() => {
    const previous = seen.current
    seen.current = { existence, runtime }
    // Fresh checkers are already checking their messages; only retained watchers need a host-return retry.
    if (!existence || previous?.existence !== existence) {
      return
    }
    // Only a returning/replaced host can change file answers; disconnects cannot prove deletion.
    if (runtime !== previous.runtime) {
      existence.recheck()
    }
  }, [existence, runtime])
}

export function useRecheckNativeChatFileLinksWhenTurnEnds(isWorking: boolean): void {
  useRecheckNativeChatFileLinksWhenSettled(
    useContext(NativeChatFileLinkExistenceContext),
    isWorking
  )
}

/** One per chat view: paths in its transcript are checked on the workspace's host, from the
 *  folder the chat runs in. */

export function useNativeChatTabFileLinkExistence(
  tabId: string
): NativeChatFileLinkExistence | null {
  const context = useNativeChatFileLinkContext(tabId)
  const worktreeId = context?.worktreeId
  const worktreePath = context?.worktreePath
  // Relative paths are checked where they resolve; files are still addressed from the workspace.
  const cwd = context?.pathBase ?? worktreePath
  const runtimeEnvironmentId = context?.runtimeEnvironmentId ?? null
  const connectionId = useAppStore((s) =>
    worktreeId ? getConnectionIdFromState(s, worktreeId) : null
  )
  const existence = useMemo(
    () =>
      worktreeId && worktreePath && cwd
        ? createNativeChatFileLinkExistence({
            cwd,
            worktreeId,
            worktreePath,
            runtimeEnvironmentId,
            connectionId
          })
        : null,
    [connectionId, cwd, runtimeEnvironmentId, worktreeId, worktreePath]
  )
  useRecheckWhenHostReturns(existence, useFileLinkHostEpoch(runtimeEnvironmentId))
  return existence
}

/** Undefined when this chat cannot open files, so nothing is underlined. */
export function useNativeChatFileLinkExists(
  enabled: boolean,
  streaming: boolean
): FileLinkExists | undefined {
  return useNativeChatFileLinkExistsFrom(
    useContext(NativeChatFileLinkExistenceContext),
    enabled,
    streaming
  )
}

/** Whether this chat's detected paths are read as Windows paths. */
export function useNativeChatFileLinkWindowsHost(): boolean {
  return useContext(NativeChatFileLinkExistenceContext)?.windowsHost ?? false
}
