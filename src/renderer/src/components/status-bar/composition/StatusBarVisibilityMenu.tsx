import { Activity, Blocks, GitCommitHorizontal, Plug } from 'lucide-react'
import React from 'react'
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { ShortcutKeyCombo } from '@/components/ui/ShortcutKeyCombo'
import { useShortcutKeyComboDetails } from '@/lib/keyboard/useShortcutLabel'
import { togglePluginsSettings } from '@/components/settings/navigation/open-plugins-settings'
import { shouldShowPluginsStatusSegment } from '@/components/app-rail/plugins-rail-page-visibility'
import { isPairedWebClientWindow } from '@/app-shell/chrome/desktop-window-chrome'
import { useAppStore } from '@/store/index'
import { AgentIcon } from '@/components/agent/icons/AgentIcon'
import { OpenCodeGoIcon } from '../accounts/provider-icons'
import { useTranslate } from '@/i18n/use-translate'
import type { StatusBarController } from './use-status-bar-controller'

export function StatusBarVisibilityMenu({
  controller
}: {
  controller: StatusBarController
}): React.JSX.Element {
  const t = useTranslate()
  const {
    menuOpen,
    menuPoint,
    recordFeatureInteraction,
    setMenuOpen,
    statusBarItems,
    toggleStatusBarItem
  } = controller
  // Plugins moved here from its status bar icon; with the app rail on it lives on the rail instead.
  const showPlugins =
    useAppStore((s) => shouldShowPluginsStatusSegment(s.settings)) && !isPairedWebClientWindow()
  const pluginsShortcut = useShortcutKeyComboDetails('view.plugins')

  return (
    <DropdownMenu open={menuOpen} onOpenChange={setMenuOpen} modal={false}>
      <DropdownMenuTrigger asChild>
        <button
          aria-hidden
          tabIndex={-1}
          className="pointer-events-none absolute size-px opacity-0"
          style={{ left: menuPoint.x, top: menuPoint.y }}
        />
      </DropdownMenuTrigger>
      <DropdownMenuContent className="min-w-0 w-fit" sideOffset={0} align="start">
        <DropdownMenuCheckboxItem
          checked={statusBarItems.includes('opencode-go')}
          onCheckedChange={() => {
            recordFeatureInteraction('usage-tracking')
            toggleStatusBarItem('opencode-go')
          }}
        >
          <OpenCodeGoIcon size={14} />
          {t('auto.components.status.bar.StatusBar.8c86cd77b0', 'OpenCode Go Usage')}
        </DropdownMenuCheckboxItem>
        <DropdownMenuCheckboxItem
          checked={statusBarItems.includes('deepseek')}
          onCheckedChange={() => {
            recordFeatureInteraction('usage-tracking')
            toggleStatusBarItem('deepseek')
          }}
        >
          <AgentIcon agent="dsh" size={14} />
          {t('auto.components.status.bar.StatusBar.deepseekUsageMenu', 'DeepSeek Balance')}
        </DropdownMenuCheckboxItem>
        <DropdownMenuCheckboxItem
          checked={statusBarItems.includes('resource-usage')}
          onCheckedChange={() => {
            recordFeatureInteraction('resource-manager')
            toggleStatusBarItem('resource-usage')
          }}
        >
          <Activity className="size-3.5" />
          {t('auto.components.status.bar.StatusBar.d1e1a7a6bf', 'Resource Manager')}
        </DropdownMenuCheckboxItem>
        <DropdownMenuCheckboxItem
          checked={statusBarItems.includes('ports')}
          onCheckedChange={() => {
            recordFeatureInteraction('ports')
            toggleStatusBarItem('ports')
          }}
        >
          <Plug className="size-3.5" />
          {t('auto.components.status.bar.StatusBar.9659e38343', 'Ports')}
        </DropdownMenuCheckboxItem>
        <DropdownMenuCheckboxItem
          checked={statusBarItems.includes('git-blame')}
          onCheckedChange={() => toggleStatusBarItem('git-blame')}
        >
          <GitCommitHorizontal className="size-3.5" />
          {t('editor.gitBlame.statusBarItem', 'Git Blame')}
        </DropdownMenuCheckboxItem>
        {showPlugins ? (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={togglePluginsSettings}>
              <Blocks className="size-3.5" />
              {t('auto.components.settings.PluginsSettingsSection.title', 'Plugins')}
              {pluginsShortcut.length > 0 ? (
                <DropdownMenuShortcut>
                  <span className="inline-flex items-center gap-1">
                    {pluginsShortcut.map((combo) => (
                      <ShortcutKeyCombo
                        key={`${combo.doubleTap}:${combo.keys.join('+')}`}
                        keys={combo.keys}
                        doubleTap={combo.doubleTap}
                      />
                    ))}
                  </span>
                </DropdownMenuShortcut>
              ) : null}
            </DropdownMenuItem>
          </>
        ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
