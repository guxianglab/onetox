import { existsSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { installRealWorkerThreadChildProcesses } from '../../worker-thread-child-process/worker-thread-child-process-real.test-fixtures'
import {
  disposeCleanupScenarios,
  git,
  makePR,
  runCleanupScenario
} from './workspace-cleanup-removal-scenario.test-fixture'

installRealWorkerThreadChildProcesses()

afterEach(disposeCleanupScenarios)

describe('workspace cleanup squash-merged branch deletion', () => {
  it('keeps the squash-merged PR branch while its merge evidence cannot be verified', async () => {
    const { repo, worktreePath, prHead, capturedOptions, outcome } = await runCleanupScenario({
      branch: 'bot/squash-merged',
      pr: makePR({ state: 'merged' })
    })

    // Review evidence has no source in this build, so the merged-branch guard never arms:
    // the workspace goes, but the branch stays until evidence can prove the merge.
    expect(capturedOptions?.verifiedMergedBranch).toBeUndefined()
    expect(outcome).toEqual({
      outcome: 'removed',
      reason: 'bot-workspace',
      branchKept: 'bot/squash-merged'
    })
    expect(existsSync(worktreePath)).toBe(false)
    expect(git(repo.path, ['rev-parse', '--verify', 'refs/heads/bot/squash-merged'])).toBe(prHead)
  })

  it('preserves the local branch if a new commit lands between recheck and removal', async () => {
    let lateHead = ''
    const { repo, worktreePath, outcome } = await runCleanupScenario({
      branch: 'bot/late-commit',
      pr: makePR({ state: 'merged' }),
      beforeRemove: ({ worktreePath: wtPath }) => {
        writeFileSync(join(wtPath, 'late.txt'), 'late work\n')
        git(wtPath, ['add', 'late.txt'])
        git(wtPath, ['commit', '-m', 'late local commit'])
        lateHead = git(wtPath, ['rev-parse', 'HEAD'])
      }
    })

    expect(outcome).toEqual({
      outcome: 'removed',
      reason: 'bot-workspace',
      branchKept: 'bot/late-commit'
    })
    expect(existsSync(worktreePath)).toBe(false)
    expect(git(repo.path, ['rev-parse', '--verify', 'refs/heads/bot/late-commit'])).toBe(lateHead)
  })

  it('preserves the local branch for a closed unmerged PR without passing verifiedMergedBranch', async () => {
    const { repo, worktreePath, prHead, capturedOptions, outcome } = await runCleanupScenario({
      branch: 'bot/closed-pr',
      pr: makePR({ state: 'closed' })
    })

    expect(capturedOptions?.verifiedMergedBranch).toBeUndefined()
    expect(outcome).toEqual({
      outcome: 'removed',
      reason: 'bot-workspace',
      branchKept: 'bot/closed-pr'
    })
    expect(existsSync(worktreePath)).toBe(false)
    expect(git(repo.path, ['rev-parse', '--verify', 'refs/heads/bot/closed-pr'])).toBe(prHead)
  })

  it('refuses verifiedMergedBranch when the branch matches repo.worktreeBaseRef', async () => {
    const { repo, worktreePath, prHead, capturedOptions, outcome } = await runCleanupScenario({
      branch: 'develop',
      worktreeBaseRef: 'develop',
      pr: makePR({ state: 'merged' })
    })

    expect(capturedOptions?.verifiedMergedBranch).toBeUndefined()
    expect(outcome).toEqual({
      outcome: 'removed',
      reason: 'bot-workspace',
      branchKept: 'develop'
    })
    expect(existsSync(worktreePath)).toBe(false)
    expect(git(repo.path, ['rev-parse', '--verify', 'refs/heads/develop'])).toBe(prHead)
  })
})
