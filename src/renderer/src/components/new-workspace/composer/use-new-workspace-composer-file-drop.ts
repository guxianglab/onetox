import { useLayoutEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import {
  createOsFileDropSequence,
  useOsFileDropOwner
} from '@/lib/files/drop/use-os-file-drop-owner'
import { getNativeFileDropRejectionMessage } from '@/lib/files/drop/native-file-drop-rejection-message'
import { useMountedRef } from '@/hooks/useMountedRef'
import type { ExecutionHostId } from '../../../../../shared/execution-host/execution-host'

type Args = {
  projectPath?: string | null
  hostId?: ExecutionHostId | null
  connectionId: string | null
  applyDrop?: (paths: string[], isCurrent: () => boolean) => Promise<void>
}

export function useNewWorkspaceComposerFileDrop(args: Args) {
  const ownerRef = useRef<HTMLElement | null>(null)
  const [sequence] = useState(createOsFileDropSequence)
  const mounted = useMountedRef()
  const identity = JSON.stringify([args.projectPath, args.hostId, args.connectionId])
  const identityRef = useRef(identity)
  useLayoutEffect(() => {
    identityRef.current = identity
  }, [identity])
  return useOsFileDropOwner(ownerRef, {
    consumer: 'agent',
    sequence,
    canAccept: Boolean(args.projectPath && args.hostId && args.applyDrop),
    captureDestination: () => {
      return {
        applyDrop: args.applyDrop,
        isCurrent: () => mounted.current && identityRef.current === identity
      }
    },
    onDrop: async (prepared, { destination }) => {
      if (!destination?.isCurrent()) {
        return
      }
      for (const failure of prepared.failures) {
        const message = getNativeFileDropRejectionMessage(failure)
        toast.error(message.title, { description: message.description })
      }
      if (prepared.paths.length > 0) {
        await destination.applyDrop?.(prepared.paths, destination.isCurrent)
      }
    }
  })
}
