import type { BuiltInWindowsTerminalShell } from '../../../../../shared/shell/launch/windows-terminal-shell'
import { WINDOWS_GIT_BASH_SHELL } from '../../../../../shared/shell/launch/windows-terminal-shell'
import { listWindowsTerminalShellChoices } from '../../../../../shared/shell/launch/windows-terminal-shell-choices'
import { translate } from '@/i18n/i18n'
import type { Translate } from '@/i18n/use-translate'

export type WindowsShellMenuEntry = {
  label: string
  shell: BuiltInWindowsTerminalShell
}

export function buildWindowsShellMenuEntries(
  {
    showWindowsShellMenu,
    hasShellLauncher,
    defaultWindowsShell,
    gitBashAvailable
  }: {
    showWindowsShellMenu: boolean
    hasShellLauncher: boolean
    defaultWindowsShell: string
    gitBashAvailable: boolean
  },
  t: Translate = translate
): WindowsShellMenuEntry[] | undefined {
  if (!showWindowsShellMenu || !hasShellLauncher) {
    return undefined
  }
  return windowsShellMenuEntriesFor(
    listWindowsTerminalShellChoices({
      defaultWindowsShell,
      gitBashAvailable
    }),
    t
  )
}

/** Menu entries for `shells`, default first; undefined for none, so the menu keeps New Terminal. */
export function windowsShellMenuEntriesFor(
  shells: readonly BuiltInWindowsTerminalShell[],
  t: Translate = translate
): WindowsShellMenuEntry[] | undefined {
  const labels: Record<BuiltInWindowsTerminalShell, string> = {
    'powershell.exe': t('auto.components.tab.bar.TabBar.2148f65e04', 'PowerShell'),
    'cmd.exe': t('auto.components.tab.bar.TabBar.1a8af49530', 'CMD Prompt'),
    [WINDOWS_GIT_BASH_SHELL]: t('auto.components.tab.bar.TabBar.efb33546ff', 'Git Bash')
  }
  return shells.length === 0 ? undefined : shells.map((shell) => ({ label: labels[shell], shell }))
}
