import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { toast } from 'sonner'
import { hasNativeFileDragTypes } from '../../../../../../shared/file-import/native-file-drop'
import {
  createOsFileDropSequence,
  useOsFileDropOwner
} from '@/lib/files/drop/use-os-file-drop-owner'
import { getNativeFileDropRejectionMessage } from '@/lib/files/drop/native-file-drop-rejection-message'
import { useMountedRef } from '@/hooks/useMountedRef'
import { useAppStore } from '@/store/index'
import {
  getFocusedDropRuntimeId,
  getSidebarProjectDropAffordance,
  isSidebarProjectDropRefusedByFocus,
  resolveSidebarProjectDropPath,
  routeSidebarProjectDrop,
  type SidebarProjectDropRoute
} from './sidebar-project-drop'
import { translate } from '@/i18n/i18n'
import { useTranslate } from '@/i18n/use-translate'
import { userNamedFileAccess } from '@/lib/files/access/local-file-access'
import { runWithFinally } from '@/lib/run-with-finally'

function refuseSidebarProjectDrop(route: SidebarProjectDropRoute): boolean {
  if (route.kind === 'runtime-focused') {
    toast.error(
      translate(
        'auto.components.sidebar.useSidebarProjectDrop.849ef13dc0',
        'Local folder drops are unavailable for server runtimes.'
      ),
      {
        description: translate(
          'auto.components.sidebar.useSidebarProjectDrop.5ccb56c7be',
          'Use Add Project to enter a host path.'
        )
      }
    )
    return true
  }
  return false
}

type SidebarProjectDropHandlers = {
  onDragEnter: (event: React.DragEvent<HTMLElement>) => void
  onDragLeave: (event: React.DragEvent<HTMLElement>) => void
}

/** The sidebar owns OS folder drops and offers to add the dropped folder as a project. */
export function useSidebarProjectDrop(): {
  dropOwnerRef: (root: HTMLElement | null) => void
  dropHandlers: SidebarProjectDropHandlers
  affordance: ReturnType<typeof getSidebarProjectDropAffordance>
} {
  const t = useTranslate()
  const openModal = useAppStore((s) => s.openModal)
  const settings = useAppStore((s) => s.settings)
  const [isDragOver, setIsDragOver] = useState(false)
  const [isHandlingDrop, setIsHandlingDrop] = useState(false)
  const handlingDropRef = useRef(false)
  const dragDepthRef = useRef(0)
  const focusedRuntimeId = getFocusedDropRuntimeId(settings)
  const remoteRuntimeActive = isSidebarProjectDropRefusedByFocus(focusedRuntimeId)
  const mountedRef = useMountedRef()

  const clearDragState = useCallback(() => {
    dragDepthRef.current = 0
    setIsDragOver(false)
  }, [])

  useEffect(() => {
    document.addEventListener('drop', clearDragState, true)
    document.addEventListener('dragend', clearDragState, true)
    return () => {
      document.removeEventListener('drop', clearDragState, true)
      document.removeEventListener('dragend', clearDragState, true)
    }
  }, [clearDragState])

  const handleProjectDropPaths = useCallback(
    async (paths: readonly string[]) => {
      const pathResolution = resolveSidebarProjectDropPath(paths)
      if (pathResolution.status === 'empty') {
        return
      }
      if (pathResolution.status === 'multiple') {
        toast.warning(
          translate(
            'auto.components.sidebar.useSidebarProjectDrop.c0315153d1',
            'Drop one folder at a time.'
          )
        )
        return
      }
      // One drop at a time: the share lookup below can take a moment.
      if (handlingDropRef.current) {
        return
      }
      handlingDropRef.current = true
      setIsHandlingDrop(true)
      await runWithFinally(
        async () => {
          try {
            // Why: re-read live state; a runtime can be focused while the drop is prepared.
            const state = useAppStore.getState()
            const route = routeSidebarProjectDrop({
              focusedRuntimeId: getFocusedDropRuntimeId(state.settings),
              path: pathResolution.path
            })
            if (!mountedRef.current || refuseSidebarProjectDrop(route)) {
              return
            }
            const stat = await window.api.fs.stat({
              filePath: pathResolution.path,
              access: userNamedFileAccess()
            })
            if (!mountedRef.current) {
              return
            }
            if (!stat.isDirectory) {
              toast.error(
                translate(
                  'auto.components.sidebar.useSidebarProjectDrop.451a4638db',
                  'Drop a folder to add it as a project.'
                )
              )
              return
            }
            openModal(
              'add-repo',
              route.kind === 'local' ? { droppedLocalPath: route.path } : undefined
            )
          } catch (error) {
            if (mountedRef.current) {
              toast.error(
                translate(
                  'auto.components.sidebar.useSidebarProjectDrop.f34a286c0d',
                  'Could not add dropped folder.'
                ),
                {
                  description: error instanceof Error ? error.message : String(error)
                }
              )
            }
          }
        },
        () => {
          handlingDropRef.current = false
          if (mountedRef.current) {
            setIsHandlingDrop(false)
          }
        }
      )
    },
    [mountedRef, openModal]
  )

  const ownerRef = useRef<HTMLElement | null>(null)
  const [sequence] = useState(createOsFileDropSequence)
  const dropOwnerRef = useOsFileDropOwner(ownerRef, {
    consumer: 'main-reader',
    sequence,
    // A remote runtime cannot add a local folder, so the drag shows "not allowed".
    canAccept: !remoteRuntimeActive,
    onDrop: async (prepared) => {
      for (const failure of prepared.failures) {
        const message = getNativeFileDropRejectionMessage(failure)
        toast.error(message.title, { description: message.description })
      }
      await handleProjectDropPaths(prepared.paths)
    }
  })

  const dropHandlers = useMemo<SidebarProjectDropHandlers>(
    () => ({
      onDragEnter: (event) => {
        if (!hasNativeFileDragTypes(event.dataTransfer.types)) {
          return
        }
        dragDepthRef.current += 1
        setIsDragOver(true)
      },
      onDragLeave: (event) => {
        if (!hasNativeFileDragTypes(event.dataTransfer.types)) {
          return
        }
        dragDepthRef.current = Math.max(0, dragDepthRef.current - 1)
        if (dragDepthRef.current === 0) {
          setIsDragOver(false)
        }
      }
    }),
    []
  )

  return {
    dropOwnerRef,
    dropHandlers,
    affordance: getSidebarProjectDropAffordance(
      {
        isDragOver,
        isHandlingDrop,
        remoteRuntimeActive
      },
      t
    )
  }
}
