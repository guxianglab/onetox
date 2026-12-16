// @orca-isolated-worker -- Suite hooks own the temporary SQL worker bundle.
import { mkdtempSync, rmSync } from 'node:fs'
import { mkdtemp, realpath } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, expect, it, onTestFinished, vi } from 'vitest'
import * as startupOpen from '../../agent-session/records/local-agent-session-record-store-startup-open'
import { retireAgentSessionRecordStore } from '../../agent-session/records/agent-session-record-store-slot'
import {
  journalSqlReaderPath,
  journalSqlWorkerPath
} from '../../../native-chat/agent-session-journal/journal-sql-worker-bundle.test-fixture'
import { removeTempDirs } from '../../../../shared/testing/remove-temp-dirs.test-support'
import type { WorktreeMeta } from '../../../../shared/worktree/meta-types'
import { gitExecFileAsync } from '../../../git/command-runner/git-exec-file'
import { partialRuntimeStore } from '../../construction/test-context/runtime-store-partial-fixture'
import { OrcaRuntimeService } from '../../orca-runtime'

const profile = vi.hoisted(() => ({ directory: '' }))
vi.mock('../../../../orca-profiles/profile-storage-paths', () => ({
  getProfileUserDataPath: () => profile.directory
}))

afterEach(async () => {
  // The URL find opens the userData-backed record store through the agents index; until its
  // database closes, the host's own userData removal fails the file with EBUSY on Windows.
  await retireAgentSessionRecordStore(async (opened) => opened?.journalDatabase.close())
  vi.restoreAllMocks()
  if (profile.directory) {
    rmSync(profile.directory, { recursive: true, force: true })
    profile.directory = ''
  }
})

function meta(instanceId: string): WorktreeMeta {
  return {
    instanceId,
    hostId: 'local',
    displayName: instanceId,
    comment: '',
    linkedIssue: null,
    linkedPR: null,
    linkedLinearIssue: null,
    isArchived: false,
    isUnread: false,
    isPinned: false,
    sortOrder: 0,
    lastActivityAt: 0
  }
}

it('reports the real branch and workspace name from a cold worktree cache', async () => {
  profile.directory = mkdtempSync(join(tmpdir(), 'orca-reference-cold-profile-'))
  const location = startupOpen.localAgentSessionRecordStoreLocation
  vi.spyOn(startupOpen, 'localAgentSessionRecordStoreLocation').mockImplementation(
    (legacySessionTabIds, teammateHomeBots) => ({
      ...location(legacySessionTabIds, teammateHomeBots),
      writerPath: journalSqlWorkerPath(),
      readerPath: journalSqlReaderPath()
    })
  )
  const root = await realpath(await mkdtemp(join(tmpdir(), 'orca-reference-cold-')))
  onTestFinished(() => removeTempDirs([root]))
  const main = join(root, 'repo')
  const linked = join(root, 'b2')
  const git = (...argv: string[]) => gitExecFileAsync(argv, { cwd: root })
  await git('init', '--quiet', main)
  await git(
    '-C',
    main,
    '-c',
    'user.name=t',
    '-c',
    'user.email=t@example.com',
    '-c',
    `core.hooksPath=${join(root, 'no-hooks')}`,
    'commit',
    '--quiet',
    '--allow-empty',
    '-m',
    'base'
  )
  await git('-C', main, 'worktree', 'add', '--quiet', '-b', 'topic-two', linked)
  const repo = {
    id: 'repo',
    path: main,
    displayName: 'repo',
    badgeColor: 'blue',
    addedAt: 1,
    kind: 'git' as const
  }
  const url = 'https://github.com/acme/web/pull/44'
  // Git lists worktree paths with forward slashes on Windows; spell the stored ids the way the
  // scan reports them so the stamp's lookup finds these rows.
  const toGitPath = (value: string): string => value.replaceAll('\\', '/')
  const rows: Record<string, WorktreeMeta> = {
    [`repo::${toGitPath(main)}`]: meta('root'),
    [`repo::${toGitPath(linked)}`]: {
      ...meta('b2'),
      displayName: '',
      linkedItems: [{ provider: 'github', type: 'pr', number: 44, url }]
    }
  }
  const coldRuntime = () =>
    new OrcaRuntimeService(
      partialRuntimeStore({
        getRepos: () => [repo],
        getRepo: (id) => (id === repo.id ? repo : undefined),
        getAllWorktreeMeta: () => rows,
        getWorktreeMeta: (id) => rows[id.replaceAll('\\', '/')],
        // The cold read stamps the repo worktree rows it resolved; this fake keeps them in memory.
        setWorktreeMeta: (target, meta) => {
          const key = target.id.replaceAll('\\', '/')
          rows[key] = { ...rows[key], ...meta }
          return rows[key]
        }
      })
    )

  const { worktree } = await coldRuntime().listWorkspaceReferences(`path:${linked}`)
  const found = await coldRuntime().findWorkspaceReferences({ query: url })

  expect(worktree).toMatchObject({ branch: 'refs/heads/topic-two', displayName: 'topic-two' })
  expect(found.matches.map((match) => match.workspace.name)).toEqual(['topic-two'])
})
