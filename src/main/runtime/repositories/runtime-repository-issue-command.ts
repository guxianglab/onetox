import type { GitRuntimeOptions } from '../../git/command-runner/git-runtime-options'
import type { Repo } from '../../../shared/repository/repo-types'
import {
  readIssueCommandUnlessWslStopped,
  writeIssueCommandUnlessWslStopped
} from '../../workspace-hooks/issue-command-file'
import { isFolderRepo } from '../../../shared/repository/repo-kind'
import { joinWorktreeRelativePath } from '../files/paths/runtime-relative-paths'
import type { RuntimeStore } from '../construction/runtime-store-contract'

type RuntimeRepositoryIssueCommandDeps = {
  resolveRepo: (selector: string) => Promise<Repo>
  getLocalGitArgs: (repo: Repo) => [] | [GitRuntimeOptions]
  getStore?: () => RuntimeStore | null
}

export class RuntimeRepositoryIssueCommand {
  constructor(private readonly deps: RuntimeRepositoryIssueCommandDeps) {}

  async read(repoSelector: string) {
    const repo = await this.deps.resolveRepo(repoSelector)
    if (isFolderRepo(repo)) {
      return {
        localContent: null,
        sharedContent: null,
        effectiveContent: null,
        localFilePath: '',
        source: 'none' as const
      }
    }
    const connectionId = null
    if (!connectionId) {
      return readIssueCommandUnlessWslStopped(repo.path, {
        gitOptions: () => this.deps.getLocalGitArgs(repo)[0] ?? {}
      })
    }
    // Why: an `ssh:` repo is not served here; it reads as having no command.
    return {
      localContent: null,
      sharedContent: null,
      effectiveContent: null,
      localFilePath: joinWorktreeRelativePath(repo.path, '.onetox/issue-command'),
      source: 'none' as const
    }
  }

  /** Save a private override on its execution host; blank content restores the shared command. */
  async write(repoSelector: string, content: string): Promise<{ ok: true }> {
    const repo = await this.deps.resolveRepo(repoSelector)
    if (isFolderRepo(repo)) {
      return { ok: true }
    }
    await writeIssueCommandUnlessWslStopped(
      repo.path,
      content,
      () => this.deps.getLocalGitArgs(repo)[0] ?? {}
    )
    return { ok: true }
  }
}
