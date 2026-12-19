// Shared seeded data and probes for the BotItemLinkChips fixtures: invented repos, people and PRs only.
import { fixtureCos } from '../../../component-fixtures/fixture-bot-panel'
import type { BotItemLinkView } from '../../../../../shared/bots/bot-items'
import type { Repo } from '../../../../../shared/repository/repo-types'
import { makeFolderWorkspace } from '@/store/folder-workspaces/folder-workspace.test-fixture'
import { useRef, useState, type ReactNode } from 'react'
import { NativeChatLinkClickContext } from '@/components/native-chat/links/actions/native-chat-link-click-context'
import { BotItemLinkChips } from './BotItemLinkChips'
import { useBotItemFileContext } from './BotItemLinks'
import { typeIntoBotItemComment } from './bot-item-comment-typing'
import { NativeChatLinkPeekProvider } from '@/components/native-chat/links/previews/native-chat-link-peek-context'

export const now = Date.now()
export const hour = 3_600_000

// A clone of acme/app on this host: the repo its links resolve against.
const REPO: Repo = {
  id: 'repo-app',
  path: '/home/fixture/app',
  displayName: 'app',
  badgeColor: '#3b82f6',
  addedAt: 0
}

export const FAILING = 41299
export const LOADING = 41298
// Pushed to since the chip last read its checks.
export const STALE_CHECKS = 41240

export const pr = (
  number: number,
  state: 'open' | 'merged',
  checks: string | null,
  title: string,
  checkedAt = now
): BotItemLinkView => ({
  kind: 'pr',
  ref: `acme/app#${number}`,
  pr: {
    shown: true,
    ref: `acme/app#${number}`,
    number,
    url: `https://github.com/acme/app/pull/${number}`,
    state,
    checks,
    review: null,
    title,
    checkedAt
  }
})

export const LINKS: BotItemLinkView[] = [
  pr(41230, 'open', 'failure', 'Share dialog: view-only links by default'),
  pr(41188, 'merged', 'success', 'Share dialog scaffolding'),
  {
    kind: 'url',
    ref: 'https://github.com/acme/app/issues/41201',
    issue: { title: 'Share links open as editable for viewers', state: 'open' }
  },
  { kind: 'file', ref: 'notes/share-dialog-mock.html' }
]

export const store = {
  repos: [REPO],
  folderWorkspaces: [
    makeFolderWorkspace({
      id: fixtureCos.folderWorkspaceId,
      projectGroupId: 'bots',
      name: fixtureCos.name,
      folderPath: '/home/fixture/.onetox/bots/cos'
    })
  ]
}

/** Link peeks as the item pane provides them. */
function PanePeeks({ children }: { children: ReactNode }): React.JSX.Element {
  const fileContext = useBotItemFileContext(fixtureCos)
  return (
    <NativeChatLinkPeekProvider fileLinkContext={fileContext?.fileLinkContext ?? null}>
      {children}
    </NativeChatLinkPeekProvider>
  )
}

// Room below for the card, which opens under the chip as tooltips do.
export const header = (links: BotItemLinkView[] = LINKS) => (
  <div className="flex flex-col gap-1.5 px-3 pb-44 pt-6">
    <div className="text-sm font-semibold text-foreground">#1385 Share dialog follow-up</div>
    <PanePeeks>
      <BotItemLinkChips bot={fixtureCos} links={links} chat="Home Chat" />
    </PanePeeks>
  </div>
)

/** A narrow item pane at the window's right edge, beside the rest of the window. */
export const narrowHeader = () => (
  <div className="flex">
    <div className="flex-1" />
    <div className="w-[360px] border-l border-border">{header()}</div>
  </div>
)

export const chip = (frame: HTMLElement, text: string): HTMLButtonElement => {
  const found = [...frame.querySelectorAll<HTMLButtonElement>('button')].find((button) =>
    button.textContent?.includes(text)
  )
  if (!found) {
    throw new Error(`Missing chip ${text}`)
  }
  return found
}

export const hover = async (frame: HTMLElement, text: string): Promise<void> => {
  hoverElement(chip(frame, text))
  await new Promise((resolve) => setTimeout(resolve, 700))
}

export const hoverElement = (element: Element): void => {
  element.dispatchEvent(new PointerEvent('pointerover', { bubbles: true, pointerType: 'mouse' }))
  // A tooltip opens on pointer movement.
  element.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, pointerType: 'mouse' }))
}

/** The item pane's keys and link handler, reduced to what they report: Escape the pane would take as
 *  Back (only when nothing before it claimed the key), the link a chip opened, and the pane's own
 *  type-to-comment handler sending stray keys into a draft, as the real pane does. */
export function PaneProbe({ links }: { links?: BotItemLinkView[] }): React.JSX.Element {
  const [log, setLog] = useState<string[]>([])
  const [draft, setDraft] = useState('')
  const pane = useRef<HTMLDivElement>(null)
  const editor = useRef<HTMLTextAreaElement>(null)
  const note = (line: string) => setLog((lines) => [...lines, line])
  const comment = {
    type: (text: string) => {
      editor.current?.focus()
      setDraft((value) => value + text)
    }
  }
  return (
    <div
      ref={pane}
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          note(event.defaultPrevented ? 'Escape: taken by the card' : 'Escape: pane goes Back')
          return
        }
        typeIntoBotItemComment(event, pane.current, comment)
      }}
    >
      <NativeChatLinkClickContext
        value={(event, url) => {
          event.preventDefault()
          note(`Opened ${url}`)
        }}
      >
        {header(links)}
      </NativeChatLinkClickContext>
      <div data-probe-log="" className="px-3 pb-3 font-mono text-xs text-muted-foreground">
        {log.length > 0 ? log.join(' | ') : 'No pane events'}
      </div>
      <textarea
        ref={editor}
        data-probe-draft=""
        aria-label="Comment draft"
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
        className="mx-3 h-8 w-64 rounded border border-border bg-background px-1 text-xs"
      />
    </div>
  )
}

export const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

export const escape = (target: Element) =>
  target.dispatchEvent(
    new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })
  )
