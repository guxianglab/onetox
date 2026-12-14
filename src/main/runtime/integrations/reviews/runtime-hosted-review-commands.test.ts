import { expect, it, vi } from 'vitest'
import type { Repo } from '../../../../shared/repository/repo-types'
import { RuntimeHostedReviewCommands } from './runtime-hosted-review-commands'
import { readHostedReviewForBranch } from '../../../source-control/hosted-review'

vi.mock('../../../source-control/hosted-review', () => ({
  readHostedReviewForBranch: vi.fn()
}))

it('hands each served hosted-review read its request hints and passes the outcome through', async () => {
  const repo: Repo = {
    id: 'repo-1',
    path: '/home/me/repo',
    displayName: 'repo',
    badgeColor: '#000',
    addedAt: 0
  }
  const outcome = {
    review: {
      provider: 'gitea' as const,
      number: 42,
      title: 'Fix the flaky check',
      state: 'open' as const,
      url: 'https://gitea.example/o/r/pulls/42',
      status: 'success' as const,
      updatedAt: '2026-12-01T00:00:00Z',
      mergeable: 'MERGEABLE' as const,
      reviewDecision: 'APPROVED' as const,
      headSha: 'abc'
    },
    readOutcome: 'provider' as const
  }
  vi.mocked(readHostedReviewForBranch).mockResolvedValue(outcome)
  const commands = new RuntimeHostedReviewCommands({
    resolveRepo: async () => repo,
    resolveTarget: async () => ({ repo, repoPath: repo.path }),
    getExecutionOptions: () => undefined,
    recordCreated: vi.fn()
  })
  const reply = await commands.getHostedReviewForBranch({
    repoSelector: 'repo-1',
    branch: 'feature',
    currentHeadOid: 'abc',
    reportReadOutcome: true,
    linkedGiteaPR: 42
  })
  // The served read carries the branch's hints, including the linked forge PR.
  expect(readHostedReviewForBranch).toHaveBeenCalledWith(
    expect.objectContaining({
      repoPath: repo.path,
      branch: 'feature',
      currentHeadOid: 'abc',
      linkedGiteaPR: 42
    })
  )
  // Callers that asked for it learn whether a provider read or a cached answer replied.
  expect(reply).toEqual(outcome)
})

it('answers bare review when the caller did not ask for the read outcome', async () => {
  const repo: Repo = {
    id: 'repo-1',
    path: '/home/me/repo',
    displayName: 'repo',
    badgeColor: '#000',
    addedAt: 0
  }
  const outcome = {
    review: null,
    readOutcome: 'cached' as const
  }
  vi.mocked(readHostedReviewForBranch).mockResolvedValue(outcome)
  const commands = new RuntimeHostedReviewCommands({
    resolveRepo: async () => repo,
    resolveTarget: async () => ({ repo, repoPath: repo.path }),
    getExecutionOptions: () => undefined,
    recordCreated: vi.fn()
  })
  const reply = await commands.getHostedReviewForBranch({
    repoSelector: 'repo-1',
    branch: 'feature'
  })
  expect(reply).toBeNull()
})
