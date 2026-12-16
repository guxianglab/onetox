import { describe, expect, it } from 'vitest'
import {
  toSshExecutionHostId,
  type ExecutionHostId
} from '../../../../../shared/execution-host/execution-host'
import {
  isUnknownTaskFolderMethodError,
  taskFolderSourceControlTarget
} from './runtime-task-folder-client'

describe('taskFolderSourceControlTarget', () => {
  it('routes only to this app or a server runtime, never to an SSH host or the unresolved owner', () => {
    expect(taskFolderSourceControlTarget(undefined)).toEqual({ kind: 'local' })
    expect(taskFolderSourceControlTarget('local')).toEqual({ kind: 'local' })
    expect(taskFolderSourceControlTarget('runtime:wsl-env')).toEqual({
      kind: 'environment',
      environmentId: 'wsl-env'
    })
    // A server runtime routes like any other; the legacy `ssh:` spelling parses as no host at all.
    expect(taskFolderSourceControlTarget('runtime:box')).toEqual({
      kind: 'environment',
      environmentId: 'box'
    })
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the legacy ssh: spelling is deliberately not an ExecutionHostId; the null route is the point.
    expect(taskFolderSourceControlTarget(toSshExecutionHostId('box') as ExecutionHostId)).toBeNull()
    expect(taskFolderSourceControlTarget('runtime:unresolved-owner')).toBeNull()
  })
})

describe('isUnknownTaskFolderMethodError', () => {
  it("treats the host's and an older relaying computer's unknown-method refusals as an older OneTox", () => {
    expect(isUnknownTaskFolderMethodError({ code: 'method_not_found', message: 'x' })).toBe(true)
    expect(
      isUnknownTaskFolderMethodError({
        code: 'forbidden',
        message:
          "Method 'git.taskFolderStatus' is not served by this computer, so it is not relayed"
      })
    ).toBe(true)
    expect(
      isUnknownTaskFolderMethodError({
        code: 'forbidden',
        message: "Method 'git.taskFolderStatus' needs 'owner', which is never relayed"
      })
    ).toBe(false)
    expect(isUnknownTaskFolderMethodError(new Error('timed out'))).toBe(false)
  })
})
