import type { Repo } from '../../../../shared/repository/repo-types'
import { getDefaultRemote } from '../../../git/remotes/repo-remote-queries'
import { getProjectRefForRemote } from '../../../gitlab/projects/gitlab-project-ref-resolution'
import { getGlabKnownHosts } from '../../../gitlab/projects/gitlab-known-host-probe'

export async function resolveRuntimeGitLabIssueSourceRemote(
  repoPath: string,
  preference?: Repo['issueSourcePreference']
): Promise<string> {
  const knownHosts = await getGlabKnownHosts(null, {})
  const localGitOptionArgs: [] = []
  const resolveProject = (remote: string) =>
    getProjectRefForRemote(repoPath, remote, knownHosts, null, ...localGitOptionArgs)
  if (preference === 'origin') {
    if (await resolveProject('origin')) {
      return 'origin'
    }
    throw new Error('No GitLab project found for origin.')
  }
  if (preference === 'upstream') {
    if (await resolveProject('upstream')) {
      return 'upstream'
    }
    if (await resolveProject('origin')) {
      return 'origin'
    }
    throw new Error('No GitLab project found for upstream or origin.')
  }
  if (await resolveProject('upstream')) {
    return 'upstream'
  }
  if (await resolveProject('origin')) {
    return 'origin'
  }
  return getDefaultRemote(repoPath)
}
