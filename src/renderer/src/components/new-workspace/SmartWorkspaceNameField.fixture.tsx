import { useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { getLocalPreflightContext } from '@/runtime/hosts/preflight/local-preflight-context'
import { localPreflightContextKey } from '@/runtime/hosts/preflight/local-preflight-context-key'
import { useAppStore } from '@/store'
import { defineFixture } from '../../component-fixtures/component-fixture'
import type { Repo } from '../../../../shared/repository/repo-types'
import SmartWorkspaceNameField from './SmartWorkspaceNameField'
import type { SmartWorkspaceNameFieldProps } from './name-field/smart-workspace-name-field-model'

const repo: Repo = {
  id: 'repo-orca',
  path: '/Users/dev/orca',
  displayName: 'orca',
  badgeColor: '#64748b',
  addedAt: 0
}

function seedSourceProviders(): void {
  const currentState = useAppStore.getState()
  useAppStore.setState({
    repos: [repo],
    preflightStatus: {
      git: { installed: true },
      glab: { installed: true, authenticated: true },
      gh: { installed: false, authenticated: false }
    },
    preflightStatusChecked: true,
    preflightStatusContextKey: localPreflightContextKey(getLocalPreflightContext(currentState)),
    refreshPreflightStatus: async () => {}
  })
}

function ComposerSurfacePreview({ initialQuery = '' }: { initialQuery?: string }) {
  const [value, setValue] = useState(initialQuery)
  const [selectedSource, setSelectedSource] =
    useState<SmartWorkspaceNameFieldProps['selectedSource']>(null)
  return (
    <div className="space-y-4 rounded-xl border border-border bg-background p-4">
      <div className="space-y-1">
        <span className="text-xs font-medium text-muted-foreground">
          Create From <span className="text-muted-foreground/70">[Optional]</span>
        </span>
        <SmartWorkspaceNameField
          repos={[repo]}
          selectedRepo={repo}
          repoId={repo.id}
          onRepoChange={() => {}}
          value={value}
          onValueChange={setValue}
          onGitLabItemSelect={(item) =>
            setSelectedSource({
              kind: item.type === 'mr' ? 'gitlab-mr' : 'gitlab-issue',
              label: `#${item.number} ${item.title}`,
              url: item.url
            })
          }
          onBranchSelect={() => {}}
          selectedSource={selectedSource}
          onClearSelectedSource={() => setSelectedSource(null)}
          branchesEnabled
        />
      </div>
      <div className="space-y-1">
        <span className="text-xs font-medium text-muted-foreground">Agent [Optional]</span>
        <div className="flex h-9 items-center rounded-md border border-input bg-background px-3 text-sm text-muted-foreground">
          OpenCode
        </div>
      </div>
      <div>
        <Button type="button" variant="ghost" size="xs" className="-ml-2">
          Advanced
          <ChevronDown />
        </Button>
      </div>
      <div className="flex justify-end">
        <Button type="button" size="sm">
          Create
        </Button>
      </div>
    </div>
  )
}

function pressControl(element: HTMLElement | null): void {
  if (!element) {
    return
  }
  const init = { bubbles: true, cancelable: true, button: 0 }
  element.dispatchEvent(new PointerEvent('pointerdown', { ...init, pointerType: 'mouse' }))
  element.dispatchEvent(new MouseEvent('mousedown', init))
  element.click()
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

async function selectMode(frame: HTMLElement, mode: string): Promise<void> {
  await wait(60)
  const tab = frame.querySelector<HTMLElement>(`[data-smart-name-mode="${mode}"]`)
  if (!tab) {
    throw new Error(`Missing source tab: ${mode}`)
  }
  pressControl(tab)
  await wait(260)
}

export const gitlab = defineFixture({
  width: 480,
  setup: seedSourceProviders,
  render: () => <ComposerSurfacePreview />,
  interact: (frame) => selectMode(frame, 'gitlab')
})
