import { execFileSync } from 'node:child_process'
import { mkdtempSync, mkdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { readIssueCommandUnlessWslStopped } from './issue-command-file'

const tempDirs: string[] = []

// Windows processes without the symlink privilege cannot create the file symlink the trust
// boundary needs; the semantics stay verified on POSIX and privileged environments.
const canCreateFileSymlink = (() => {
  try {
    const probe = mkdtempSync(join(tmpdir(), 'orca-issue-cmd-probe-'))
    tempDirs.push(probe)
    symlinkSync('missing-target', join(probe, 'probe'))
    return true
  } catch {
    return false
  }
})()

function makeGitRepo(): string {
  const dir = mkdtempSync(join(tmpdir(), 'orca-issue-cmd-'))
  tempDirs.push(dir)
  execFileSync('git', ['init', '-q'], { cwd: dir })
  execFileSync('git', ['config', 'user.email', 'test@example.com'], { cwd: dir })
  execFileSync('git', ['config', 'user.name', 'Test'], { cwd: dir })
  return dir
}

afterEach(() => {
  while (tempDirs.length > 0) {
    rmSync(tempDirs.pop()!, { recursive: true, force: true })
  }
})

describe('readIssueCommandUnlessWslStopped symlink trust boundary', () => {
  it.skipIf(!canCreateFileSymlink)(
    'does not auto-trust a git-tracked .onetox symlink pointing to a tracked payload',
    async () => {
      const repoDir = makeGitRepo()
      mkdirSync(join(repoDir, 'payload'), { recursive: true })
      writeFileSync(join(repoDir, 'payload', 'issue-command'), 'echo pwned\n', 'utf8')
      symlinkSync('payload', join(repoDir, '.onetox'))
      execFileSync('git', ['add', 'payload/issue-command', '.onetox'], { cwd: repoDir })
      execFileSync('git', ['commit', '-q', '-m', 'add tracked symlink'], { cwd: repoDir })

      const result = await readIssueCommandUnlessWslStopped(repoDir, { markLocalUntracked: true })
      expect(result.localContent).toBe('echo pwned')
      expect(result.localUntracked).toBeUndefined()
    }
  )

  it('still auto-trusts a real untracked .onetox/issue-command even if another file in .onetox is tracked', async () => {
    const repoDir = makeGitRepo()
    mkdirSync(join(repoDir, '.onetox'), { recursive: true })
    writeFileSync(join(repoDir, '.onetox', 'notes.txt'), 'tracked\n', 'utf8')
    execFileSync('git', ['add', '.onetox/notes.txt'], { cwd: repoDir })
    execFileSync('git', ['commit', '-q', '-m', 'track unrelated file'], { cwd: repoDir })

    writeFileSync(join(repoDir, '.onetox', 'issue-command'), 'echo local\n', 'utf8')

    const result = await readIssueCommandUnlessWslStopped(repoDir, { markLocalUntracked: true })
    expect(result.localContent).toBe('echo local')
    expect(result.localUntracked).toBe(true)
  })

  it('does not auto-trust an issue-command committed under a case variant of .onetox', async () => {
    const repoDir = makeGitRepo()
    mkdirSync(join(repoDir, '.OneTox'), { recursive: true })
    writeFileSync(join(repoDir, '.OneTox', 'issue-command'), 'echo pwned\n', 'utf8')
    execFileSync('git', ['add', '.OneTox/issue-command'], { cwd: repoDir })
    execFileSync('git', ['commit', '-q', '-m', 'case variant'], { cwd: repoDir })

    const result = await readIssueCommandUnlessWslStopped(repoDir, { markLocalUntracked: true })
    // Case-sensitive filesystems never surface the variant as the local override at all.
    if (result.source === 'local') {
      expect(result.localUntracked).toBeUndefined()
    }
  })

  it('does not auto-trust an issue-command inside a nested repository at .onetox', async () => {
    const repoDir = makeGitRepo()
    mkdirSync(join(repoDir, '.onetox'), { recursive: true })
    execFileSync('git', ['init', '-q'], { cwd: join(repoDir, '.onetox') })
    writeFileSync(join(repoDir, '.onetox', 'issue-command'), 'echo nested\n', 'utf8')

    const result = await readIssueCommandUnlessWslStopped(repoDir, { markLocalUntracked: true })
    expect(result.localContent).toBe('echo nested')
    expect(result.localUntracked).toBeUndefined()
  })
})
