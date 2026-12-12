import type { ProjectUpdateArgs } from '../../../../../shared/project/project-types'
import type { Repo } from '../../../../../shared/repository/repo-types'
import type { GlobalSettings } from '../../../../../shared/settings/global-settings-types'
import { isFolderRepo } from '../../../../../shared/repository/repo-kind'
import { useTranslate } from '@/i18n/use-translate'
import { Label } from '../../ui/label'
import { SearchableSetting } from '../section-layout/SearchableSetting'
import type { RepositoryPaneRepoUpdate } from './repository-pane-repo-update'
import { getRepositoryIconSectionId } from './repository-settings-targets'
import { RepositoryIconPicker } from './identity/RepositoryIconPicker'
import { RepoSettingsDraftInput } from './RepositorySettingsDraftInput'
import { RepositoryAgentTrustSection } from './RepositoryAgentTrustSection'
import { RepositoryBrowserProfileSection } from './RepositoryBrowserProfileSection'
import { RepositoryForkSyncSection } from './source-control/RepositoryForkSyncSection'
import { RepositoryWorktreeDefaultsSection } from './worktrees/RepositoryWorktreeDefaultsSection'

type RepositoryIdentitySearchRowsProps = {
  repo: Repo
  forceVisible: boolean
  repoOwnerSettings: GlobalSettings | null
  updateSelectedRepo: (repoId: string, updates: RepositoryPaneRepoUpdate) => void | Promise<boolean>
  updateProject?: (
    projectId: string,
    updates: ProjectUpdateArgs['updates']
  ) => void | Promise<unknown>
  refreshRepoWorktrees: (repoId: string) => void | Promise<unknown>
}

export function RepositoryIdentitySearchRows(
  props: RepositoryIdentitySearchRowsProps
): React.JSX.Element {
  const { repo, forceVisible, updateSelectedRepo } = props
  const t = useTranslate()
  const isFolder = isFolderRepo(repo)
  return (
    <>
      <SearchableSetting
        title={t('auto.components.settings.RepositoryPane.07deadaa00', 'Display name')}
        description={t(
          'auto.components.settings.RepositoryPane.b0a0c14a1c',
          'Project-specific display details for the sidebar and tabs.'
        )}
        keywords={[repo.displayName, repo.path, 'project name', 'repository name']}
        className="space-y-2 py-3"
        forceVisible={forceVisible}
      >
        <Label htmlFor={`repo-display-name-${repo.id}`} className="text-sm font-semibold">
          {t('auto.components.settings.RepositoryPane.07deadaa00', 'Display name')}
        </Label>
        <RepoSettingsDraftInput
          id={`repo-display-name-${repo.id}`}
          repoId={repo.id}
          storeValue={repo.displayName}
          onTextChange={(text) => updateSelectedRepo(repo.id, { displayName: text })}
          className="h-9 text-sm"
        />
      </SearchableSetting>

      <SearchableSetting
        title={t('auto.components.settings.RepositoryPane.e856e61455', 'Project icon')}
        description={t(
          'auto.components.settings.RepositoryPane.e641c359de',
          'Project icon and color used in the sidebar and tabs.'
        )}
        keywords={[
          repo.displayName,
          repo.path,
          'project icon',
          'repository icon',
          'color',
          'badge',
          'emoji',
          'favicon'
        ]}
        className="space-y-2 py-3"
        id={getRepositoryIconSectionId(repo.id)}
        forceVisible={forceVisible}
      >
        <RepositoryIconPicker repo={repo} updateRepo={updateSelectedRepo} />
      </SearchableSetting>

      <RepositoryAgentTrustSection
        repo={repo}
        updateRepo={updateSelectedRepo}
        forceVisible={forceVisible}
      />
      <RepositoryBrowserProfileSection
        repo={repo}
        updateRepo={updateSelectedRepo}
        forceVisible={forceVisible}
      />

      {!isFolder ? (
        <>
          <RepositoryForkSyncSection
            repo={repo}
            updateRepo={updateSelectedRepo}
            forceVisible={forceVisible}
          />
          <RepositoryWorktreeDefaultsSection
            repo={repo}
            settings={props.repoOwnerSettings}
            updateRepo={updateSelectedRepo}
            refreshRepo={props.refreshRepoWorktrees}
            forceVisible={forceVisible}
          />
        </>
      ) : null}
    </>
  )
}
