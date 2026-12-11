import { z } from 'zod'
import { lazyZodSchema } from '../../schema/lazy-zod-schema'
import { requiredString } from '../rpc-param-primitives'
import { OptionalExecutionHostId } from '../workspaces/worktree-params'

export const RepoSelector = lazyZodSchema(() =>
  z.object({
    repo: requiredString('Missing repo selector')
  })
)

/** `repoHostId` narrows a repo id set up on several hosts. */
export const RepoWithHost = lazyZodSchema(() =>
  RepoSelector.extend({ repoHostId: OptionalExecutionHostId })
)
