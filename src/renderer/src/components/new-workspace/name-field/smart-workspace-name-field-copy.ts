import { translate } from '@/i18n/i18n'
import type { Translate } from '@/i18n/use-translate'
import type { SmartNameMode } from '../../../../../shared/new-workspace/smart-workspace-source-results'

export function getSmartWorkspaceNameFieldCopy(
  {
    repoBackedSourcesDisabled,
    branchesEnabled,
    disabled,
    disabledPlaceholder,
    mode
  }: {
    repoBackedSourcesDisabled: boolean
    branchesEnabled: boolean
    disabled: boolean
    disabledPlaceholder?: string
    mode: SmartNameMode
  },
  t: Translate = translate
) {
  const smartPlaceholder = repoBackedSourcesDisabled
    ? t(
        'auto.components.new.workspace.SmartWorkspaceNameField.placeholderWorkspaceName',
        'Type a workspace name'
      )
    : branchesEnabled
      ? t(
          'auto.components.new.workspace.SmartWorkspaceNameField.placeholderSmartWithBranchGitLab',
          'Type a name, #1234, branch, or GitLab URL'
        )
      : t(
          'auto.components.new.workspace.SmartWorkspaceNameField.placeholderSmartGitLab',
          'Type a name, #1234, or GitLab URL'
        )
  const placeholder = disabled
    ? (disabledPlaceholder ??
      t('auto.components.new.workspace.SmartWorkspaceNameField.unavailable', 'Unavailable'))
    : mode === 'smart'
      ? smartPlaceholder
      : mode === 'gitlab'
        ? t(
            'auto.components.new.workspace.SmartWorkspaceNameField.searchGitLab',
            'Search GitLab MRs and issues'
          )
        : mode === 'branches'
          ? t(
              'auto.components.new.workspace.SmartWorkspaceNameField.searchBranches',
              'Search branches'
            )
          : t(
              'auto.components.new.workspace.SmartWorkspaceNameField.workspaceName',
              'Workspace name'
            )

  return {
    placeholder
  }
}
