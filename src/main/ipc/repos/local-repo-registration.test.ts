// Review round 2 repro: registering a local repo at a path where an old SSH repo row (legacy
// `ssh:` execution host, no connectionId) already existed reused that unreachable row. Every
// reuse branch must prove local ownership, so the registration creates a fresh local record
// instead and leaves the legacy row untouched.
import { mkdir, mkdtemp, realpath, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { gitExecFileAsync } from '../../git/command-runner/git-exec-file'
import { addLocalRepoFromPath } from './local-repo-registration'
import { Store } from '../../persistence/loading-store/store'
import { closeTestStores, createSqliteTestStore } from '../../persistence/persistence-test-harness'
import type { Repo } from '../../../shared/repository/repo-types'

let sandbox: string
let store: Store

beforeEach(async () => {
  sandbox = await realpath(await mkdtemp(join(tmpdir(), 'orca-local-repo-registration-')))
  store = createSqliteTestStore(Store, {
    dataFile: join(sandbox, 'profile', 'data.json')
  })
})

afterEach(async () => {
  await closeTestStores()
  await rm(sandbox, { recursive: true, force: true, maxRetries: 3 })
})

async function makeLocalCheckout(): Promise<string> {
  const project = join(sandbox, 'project')
  await mkdir(project, { recursive: true })
  await gitExecFileAsync(['init'], { cwd: project })
  await writeFile(join(project, 'README.md'), 'project')
  return project
}

/** Persisted rows can still carry the legacy `ssh:` spelling this build's type no longer names. */
function legacySshRepo(path: string): Repo {
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the fixture deliberately stores the removed `ssh:` host spelling, which the current Repo type no longer admits; asserting it is the scenario.
  return {
    id: 'legacy-ssh-repo',
    path,
    displayName: 'Old server checkout',
    badgeColor: '',
    addedAt: 1,
    kind: 'git',
    executionHostId: 'ssh:old-target'
  } as unknown as Repo
}

function localRepo(id: string, path: string): Repo {
  return {
    id,
    path,
    displayName: 'Local checkout',
    badgeColor: '',
    addedAt: 2,
    kind: 'git'
  }
}

it('creates a fresh local record instead of reusing an SSH-only legacy repo at the same path', async () => {
  const project = await makeLocalCheckout()
  store.addRepo(legacySshRepo(project))

  const result = await addLocalRepoFromPath(store, project)
  if ('error' in result) {
    throw new Error(result.error)
  }
  expect(result.alreadyExisted).toBe(false)
  expect(result.repo.id).not.toBe('legacy-ssh-repo')
  expect(result.repo.executionHostId ?? 'local').toBe('local')
  // The legacy row stays exactly as it was: unreachable ownership, never adopted.
  const kept = store.getRepos().find((repo) => repo.id === 'legacy-ssh-repo')
  expect(kept?.executionHostId).toBe('ssh:old-target')
  expect(store.getRepos()).toHaveLength(2)
})

it('reuses the local record first in line when a legacy SSH row shares the path', async () => {
  const project = await makeLocalCheckout()
  store.addRepo(legacySshRepo(project))
  store.addRepo(localRepo('local-first', project))

  const result = await addLocalRepoFromPath(store, project)
  if ('error' in result) {
    throw new Error(result.error)
  }
  expect(result.alreadyExisted).toBe(true)
  expect(result.repo.id).toBe('local-first')
  expect(store.getRepos()).toHaveLength(2)
})

it('skips the legacy SSH row when registering a folder project over the same path', async () => {
  const project = await makeLocalCheckout()
  store.addRepo(legacySshRepo(project))

  const result = await addLocalRepoFromPath(store, project, 'folder')
  if ('error' in result) {
    throw new Error(result.error)
  }
  expect(result.alreadyExisted).toBe(false)
  expect(result.repo.id).not.toBe('legacy-ssh-repo')
  expect(result.repo.kind).toBe('folder')
})
