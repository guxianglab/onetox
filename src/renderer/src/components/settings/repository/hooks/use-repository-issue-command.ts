import { useCallback, useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import type { ExecutionHostId } from '../../../../../../shared/execution-host/execution-host'
import {
  readRuntimeIssueCommand,
  writeRuntimeIssueCommand
} from '@/runtime/repo-hooks/runtime-hooks-client'

export function useRepositoryIssueCommand({
  repoId,
  repoHostIdentity,
  selectedHostId
}: {
  repoId: string
  repoHostIdentity: string
  selectedHostId: ExecutionHostId
}): {
  issueCommandDraft: string
  setIssueCommandDraft: (value: string) => void
  hasSharedIssueCommand: boolean
  issueCommandSaveError: string | null
  /** The host could not read the command, so it is unknown; editing would overwrite it. */
  issueCommandReadOnly: boolean
  commitIssueCommand: () => Promise<void>
} {
  const [issueCommandDraft, setIssueCommandDraft] = useState('')
  const [hasSharedIssueCommand, setHasSharedIssueCommand] = useState(false)
  const [issueCommandSaveError, setIssueCommandSaveError] = useState<string | null>(null)
  const [issueCommandReadOnly, setIssueCommandReadOnly] = useState(false)
  const issueCommandDraftRef = useRef(issueCommandDraft)
  const lastCommittedIssueCommandRef = useRef('')
  // Unknown content must never be saved over: an empty draft would delete the hidden override.
  const contentUnknownRef = useRef(true)
  const updateIssueCommandDraft = useCallback((value: string) => {
    issueCommandDraftRef.current = value
    setIssueCommandDraft(value)
  }, [])

  useEffect(() => {
    updateIssueCommandDraft('')
    setHasSharedIssueCommand(false)
    setIssueCommandSaveError(null)
    setIssueCommandReadOnly(false)
    contentUnknownRef.current = true
    let cancelled = false
    void readRuntimeIssueCommand(selectedHostId, repoId)
      .then((result) => {
        if (cancelled) {
          return
        }
        if (result.status === 'error') {
          setIssueCommandReadOnly(true)
          return
        }
        const localContent = result.localContent ?? ''
        contentUnknownRef.current = false
        setIssueCommandReadOnly(false)
        // Text typed while the read was pending is the user's; the read fills only an empty box.
        if (!issueCommandDraftRef.current.trim()) {
          updateIssueCommandDraft(localContent)
        }
        setHasSharedIssueCommand(Boolean(result.sharedContent))
        lastCommittedIssueCommandRef.current = localContent
      })
      .catch(() => {
        // A failed read stays editable, as before; only a refused one is known to hide content.
        if (cancelled) {
          return
        }
        contentUnknownRef.current = false
        setHasSharedIssueCommand(false)
        lastCommittedIssueCommandRef.current = ''
      })

    return () => {
      cancelled = true
      const draft = issueCommandDraftRef.current.trim()
      if (!contentUnknownRef.current && draft !== lastCommittedIssueCommandRef.current) {
        void writeRuntimeIssueCommand(selectedHostId, repoId, draft).catch((error) => {
          console.error('[RepositoryHooksSection] Failed to save issue command on unmount:', error)
        })
      }
    }
  }, [repoHostIdentity, repoId, selectedHostId, updateIssueCommandDraft])

  const commitIssueCommand = useCallback(async (): Promise<void> => {
    if (contentUnknownRef.current) {
      return
    }
    const trimmed = issueCommandDraft.trim()
    updateIssueCommandDraft(trimmed)
    // A blur with no edit saves nothing.
    if (trimmed === lastCommittedIssueCommandRef.current) {
      return
    }
    try {
      await writeRuntimeIssueCommand(selectedHostId, repoId, trimmed)
      lastCommittedIssueCommandRef.current = trimmed
      setIssueCommandSaveError(null)
    } catch (error) {
      console.error('[RepositoryHooksSection] Failed to write issue command:', error)
      const message =
        error instanceof Error ? error.message : 'Failed to save GitHub issue command.'
      setIssueCommandSaveError(message)
      toast.error(message)
    }
  }, [issueCommandDraft, repoId, selectedHostId, updateIssueCommandDraft])

  return {
    issueCommandDraft,
    setIssueCommandDraft: updateIssueCommandDraft,
    hasSharedIssueCommand,
    issueCommandSaveError,
    issueCommandReadOnly,
    commitIssueCommand
  }
}
