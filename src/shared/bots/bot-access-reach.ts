// Who can ask a bot, what that lets them reach through it, and what to change before sharing it.
// One owner for every Who can ask surface (setup dialogs, connector rows, the phone); each side words it
// from BOT_ACCESS_COPY.
import {
  newChatPermissionMode,
  type AgentChatPermissionChoice,
  type AgentChatPermissionMode
} from '../agent-launch/permissions/agent-chat-permission-mode'
import { chatAsksNoApprovals } from '../agent-launch/permissions/agent-chat-permission-support'
import type { Bot } from '../bot-types'
import { botAccessCopy, type BotAccessCopyId } from './bot-access-copy'
import { finalSentenceStop, joinSentences } from '../text/sentence-joining'

/** The permission new bot conversations start in; null when this side can't know it (the agent's own
 *  settings, or an app default the phone can't read). */
export type BotStartingPermission = {
  mode: AgentChatPermissionMode | null
  /** The owner picked a mode this agent doesn't offer, so it starts in Ask (savedChatPermissionMode). */
  fellBackFrom: AgentChatPermissionMode | null
  /** The agent asks no approvals, so no other mode can be set. */
  fixed?: true
}

/** As bot-chat-session starts a conversation: the bot's own mode, else the app's new-chat choice. */
export function botStartingPermission(
  bot: { agent: string; permissionMode?: Bot['permissionMode'] },
  appDefault: AgentChatPermissionChoice | null
): BotStartingPermission {
  if (chatAsksNoApprovals(bot.agent)) {
    return { mode: 'full-access', fellBackFrom: null, fixed: true }
  }
  if (bot.permissionMode) {
    const mode = newChatPermissionMode(bot.agent, bot.permissionMode)
    const effective = mode === 'own' ? null : mode
    return {
      mode: effective,
      fellBackFrom:
        effective !== null && effective !== bot.permissionMode ? bot.permissionMode : null
    }
  }
  return { mode: appDefault === 'own' ? null : appDefault, fellBackFrom: null }
}

/** The lines under a permission, in order: the fallback, then the caveat. */
export function botPermissionNotes(
  _agent: string,
  permission: BotStartingPermission
): BotAccessCopyId[] {
  const { mode } = permission
  const notes: BotAccessCopyId[] = []
  if (permission.fellBackFrom) {
    notes.push('permissionFellBack')
  }
  // Approvals are answered in the thread, by whoever asked (external-conversation-chat-prompts).
  if (mode !== 'full-access') {
    notes.push('whoeverAskedApproves')
  }
  return notes
}

export type BotReachLine =
  | { kind: 'computer' }
  | { kind: 'permission'; permission: BotStartingPermission; notes: BotAccessCopyId[] }

/** What anyone who can ask the bot reaches through it. */
export function botAccessReach(input: {
  agent: string
  permission: BotStartingPermission
}): BotReachLine[] {
  return [
    { kind: 'computer' },
    {
      kind: 'permission',
      permission: input.permission,
      notes: botPermissionNotes(input.agent, input.permission)
    }
  ]
}

/** One reach line for a side that words it itself (the phone). `mode` words a permission mode as that
 *  side shows it; `copy` translates the table, English when absent. */
export function botReachLineText(
  line: BotReachLine,
  context: {
    name: string
    agentLabel: string
    place: { computer: string }
    mode: (mode: AgentChatPermissionMode) => { label: string; description: string }
    copy?: (id: BotAccessCopyId, values?: Record<string, string | number>) => string
  }
): { title: string; detail?: string } {
  const { name } = context
  const copy = context.copy ?? botAccessCopy
  switch (line.kind) {
    case 'computer':
      return {
        title: copy('reachComputer', context.place),
        detail: copy('reachComputerDetail')
      }
    case 'permission': {
      const { mode, fellBackFrom } = line.permission
      const notes = line.notes.map((id) =>
        copy(id, {
          name,
          agent: context.agentLabel,
          mode: fellBackFrom ? context.mode(fellBackFrom).label : ''
        })
      )
      if (!mode) {
        return { title: copy('reachPermissionUnknown'), detail: joinSentences(notes) }
      }
      const words = context.mode(mode)
      return {
        title: copy('reachPermission', { mode: words.label }),
        detail: joinSentences([
          `${words.description}${finalSentenceStop(words.description)}`,
          ...notes
        ])
      }
    }
  }
}

/** One line of the desktop's access confirm: shorter than a reach line, with no detail under it. */
export type BotAccessConfirmRow =
  | { kind: 'computer' }
  /** Full access: nothing waits for an approval. */
  | { kind: 'no-approvals' }
  /** A starting mode this side can't read: it may never ask. */
  | { kind: 'may-skip-approvals' }
  /** Ask or Auto: whoever asked answers its prompts. */
  | { kind: 'approves' }

/** The access confirm's tone and rows. `high` (red) when the setup reaches far: Full access, or a
 *  starting mode this side can't read (it may never ask); else `medium` (amber). */
export function botAccessConfirm(input: { permission: BotStartingPermission }): {
  tone: 'high' | 'medium'
  rows: BotAccessConfirmRow[]
} {
  const { mode } = input.permission
  const tone = mode === 'full-access' || mode === null ? 'high' : 'medium'
  return {
    tone,
    rows: [
      { kind: 'computer' },
      {
        kind:
          mode === 'full-access'
            ? 'no-approvals'
            : mode === null
              ? 'may-skip-approvals'
              : 'approves'
      }
    ]
  }
}

export type BotAccessFix = 'only-me' | 'ask-for-approval'

export type BotAccessAdvice = {
  /** Someone else can ask, and the setup reaches far: Full access. */
  open: boolean
  fixes: BotAccessFix[]
}

/** Advice only once someone else can ask and the setup is open; Keep only me always comes first. */
export function botAccessAdvice(input: {
  others: number
  permission: BotStartingPermission
}): BotAccessAdvice {
  const { mode } = input.permission
  const open = input.others > 0 && mode === 'full-access'
  if (!open) {
    return { open, fixes: [] }
  }
  const fixes: BotAccessFix[] = ['only-me']
  // Unknown counts: a starting mode we can't read may never ask.
  if (!input.permission.fixed && (mode === null || mode === 'full-access' || mode === 'auto')) {
    fixes.push('ask-for-approval')
  }
  return { open, fixes }
}

type CopyLine = { id: BotAccessCopyId; values: Record<string, string | number> }

/** The summary's two lines, as copy ids and the names they fill. */
export function botAccessSummary(others: readonly string[]): { who: CopyLine; control: CopyLine } {
  if (others.length === 0) {
    return { who: { id: 'summaryOnlyYou', values: {} }, control: { id: 'controlNone', values: {} } }
  }
  const control: CopyLine =
    others.length === 1
      ? { id: 'controlOne', values: { person: others[0] } }
      : { id: 'controlMany', values: {} }
  if (others.length === 1) {
    return { who: { id: 'summaryOne', values: { person: others[0] } }, control }
  }
  if (others.length <= 3) {
    return {
      who: {
        id: 'summarySome',
        values: { people: others.slice(0, -1).join(', '), last: others.at(-1)! }
      },
      control
    }
  }
  return { who: { id: 'summaryMany', values: { count: others.length } }, control }
}
