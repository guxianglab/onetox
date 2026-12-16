// "Open in OneTox" and "Review in OneTox" across this computer and every paired server, as the phone resolves them.
import { toast } from 'sonner'
import { translate } from '@/i18n/i18n'
import { selectExecutionHostDisplayLabel } from '@/runtime/hosts/display/execution-host-display-label'
import { useAppStore } from '@/store'
import type { Bot } from '../../../shared/bot-types'
import {
  resolveBotLink,
  type BotLinkHostAnswer,
  type BotLinkResolution
} from '../../../shared/bots/bot-link-resolution'
import { openBotItemNumber, type BotItemNumberOpen } from '@/components/bots/items/bot-item-open'
import {
  LOCAL_EXECUTION_HOST_ID,
  type ExecutionHostId
} from '../../../shared/execution-host/execution-host'
import {
  readBotHostIds,
  readBotHostState,
  readHostBots,
  readUpdateNeededBotHosts
} from './bot-catalog-snapshot'
import { openBotHome, openBotHomeTab, refreshBots } from './bot-catalog'
import { botTarget } from './bot-hosts'
import {
  openExistingStructuredSession,
  pairedBotThreadOpenDeps
} from './agent-session/open/open-existing-structured-session'
import { showChatOpenUnavailable } from './agent-session/open/chat-open-failure-toast'
import { activateStructuredAgentSessionById } from './agent-session/structured-agent-session-tab-activation'
import { isHome } from '../../../shared/bots/bot-homes'
import type { BotDeepLink } from '../../../shared/bot-deep-link'
import { folderWorkspaceKey } from '../../../shared/workspace/identity/workspace-scope'
import { selectFolderWorkspaces } from '@/store/workspaces/catalog/workspace-record-fields'
import { runtimeTargetEnvironmentId } from '@/runtime/rpc/targets/runtime-client-target'
import { getRuntimeEnvironmentRegistration } from '@/runtime/rpc/environment-revisions/runtime-environment-revision'
import { getRuntimeEnvironmentConnectionGeneration } from '@/store/slices/runtime-status/runtime-status-connection-generation'
import {
  bindPendingBotThreadChat,
  bindPendingBotThreadHost,
  cancelPendingBotThreadOpen,
  runBotThreadOpen
} from './agent-session/open/bot-thread-open-lifecycle'
import {
  withBotThreadOpenNavigation,
  type BotThreadNavigate
} from './agent-session/open/bot-thread-open-navigation'

type LinkConversation = NonNullable<BotDeepLink['conversation']>

function sayThreadMissing(): void {
  toast.info(translate('bots.deepLink.missing', "That conversation isn't open on this computer."))
}

/** Every bot host's answer from the catalog: a disconnected server can't say, an older one can't list. */
export function botLinkHostAnswers(): BotLinkHostAnswer<Bot, ExecutionHostId>[] {
  return [
    ...readBotHostIds().map((hostId): BotLinkHostAnswer<Bot, ExecutionHostId> => ({
      hostId,
      answer:
        readBotHostState(hostId) === 'live'
          ? { kind: 'bots', bots: readHostBots(hostId) }
          : { kind: 'unreachable' }
    })),
    ...readUpdateNeededBotHosts().map((hostId): BotLinkHostAnswer<Bot, ExecutionHostId> => ({
      hostId,
      answer: { kind: 'no-capability' }
    }))
  ]
}

function hostNames(hostIds: readonly ExecutionHostId[]): string {
  const state = useAppStore.getState()
  return hostIds.map((hostId) => selectExecutionHostDisplayLabel(state, hostId)).join(', ')
}

export function sayUnreachable(hostIds: readonly ExecutionHostId[]): void {
  toast.info(
    translate(
      'bots.deepLink.unreachable',
      "Couldn't reach {{hosts}}. The bot may be there; open the link again once it's back.",
      { hosts: hostNames(hostIds) }
    )
  )
}

/** The chat a server bot's home linked to the thread, read fresh from the server's folders. */
async function serverThreadSession(
  bot: Bot,
  conversation: LinkConversation
): Promise<string | null> {
  const store = useAppStore.getState()
  await store.fetchFolderWorkspaces({
    runtimeEnvironmentId: runtimeTargetEnvironmentId(botTarget(bot))
  })
  const home = selectFolderWorkspaces(useAppStore.getState()).find((workspace) =>
    isHome(workspace, [bot])
  )
  const link = home?.externalConversations?.find(
    (entry) => entry.source === conversation.source && entry.externalId === conversation.externalId
  )
  return link?.sessionId ?? null
}

/**
 * Opens the bot on whichever computer lists it. `conversation`: this computer had no chat for the
 * link's thread, so a server's bot opens the server's chat for it. A thread no computer has a chat
 * for (its message never arrived, or the chat is gone) only says so: its Home is a different chat.
 */
export function openBotLinkHome(
  botId: string,
  conversation: LinkConversation | null
): Promise<void> {
  if (!conversation) {
    cancelPendingBotThreadOpen()
    return resolveBotLinkHome(botId)
  }
  return runBotThreadOpen(
    JSON.stringify([botId, conversation.source, conversation.externalId]),
    (signal) =>
      withBotThreadOpenNavigation(signal, (navigate) =>
        resolveBotLinkHome(botId, { conversation, signal, navigate })
      )
  )
}

async function resolveBotLinkHome(
  botId: string,
  link?: { conversation: LinkConversation; signal: AbortSignal; navigate: BotThreadNavigate }
): Promise<void> {
  await refreshBots()
  if (link?.signal.aborted) {
    return
  }
  const resolution = resolveBotLink(botId, botLinkHostAnswers())
  switch (resolution.kind) {
    case 'open': {
      const { hostId, bot } = resolution.match
      if (!link) {
        await openBotHomeTab(bot)
        return
      }
      const { conversation, signal, navigate } = link
      const target = botTarget(bot)
      const environmentId = runtimeTargetEnvironmentId(target)
      const registration = environmentId
        ? getRuntimeEnvironmentRegistration(environmentId)
        : undefined
      const currentPairing = (): boolean =>
        !environmentId || getRuntimeEnvironmentRegistration(environmentId) === registration
      if (environmentId) {
        const connection = getRuntimeEnvironmentConnectionGeneration(environmentId)
        bindPendingBotThreadHost(
          signal,
          () =>
            currentPairing() &&
            getRuntimeEnvironmentConnectionGeneration(environmentId) === connection
        )
      }
      const sessionId =
        hostId === LOCAL_EXECUTION_HOST_ID ? null : await serverThreadSession(bot, conversation)
      if (signal.aborted || !currentPairing()) {
        return
      }
      if (!sessionId) {
        sayThreadMissing()
        return
      }
      const workspaceId = folderWorkspaceKey(bot.folderWorkspaceId)
      bindPendingBotThreadChat(signal, {
        executionHostId: hostId,
        worktreeId: workspaceId,
        sessionId
      })
      // Home selects the paired workspace and starts its ordinary tab subscription.
      if (!navigate(() => openBotHome(bot))) {
        return
      }
      const current = (): boolean => {
        const { activeWorktreeId, activeWorkspaceExecutionHostId, activeView } =
          useAppStore.getState()
        return (
          !signal.aborted &&
          currentPairing() &&
          activeWorktreeId === workspaceId &&
          activeWorkspaceExecutionHostId === hostId &&
          activeView === 'terminal'
        )
      }
      await openExistingStructuredSession(
        { workspaceId, sessionId },
        {
          target,
          deps: pairedBotThreadOpenDeps(workspaceId, sessionId, target, signal, current, (args) =>
            navigate(() => activateStructuredAgentSessionById(args))
          ),
          current,
          present: (outcome, result) => {
            if (outcome === 'gone') {
              sayThreadMissing()
            } else if (outcome === 'host-cannot-open') {
              toast.error(
                translate(
                  'auto.lib.activateAiVaultStructuredSession.hostCannotOpen',
                  "This chat can't be reopened until OneTox is updated."
                )
              )
            } else if (outcome === 'unavailable') {
              showChatOpenUnavailable({
                detail: result.kind === 'failed' ? result.failure.detail : undefined,
                retry: () => openBotLinkHome(botId, conversation)
              })
            }
          }
        }
      )
      return
    }
    case 'missing':
      // An unknown or deleted bot opens nothing, as before bare links were read.
      if (link) {
        sayThreadMissing()
      }
      return
    case 'pick':
    case 'unreachable':
    case 'update-needed':
      sayNotOpened(resolution)
  }
}

/** Why a link whose bot was found on no one computer opens nothing. */
function sayNotOpened(
  resolution: Exclude<BotLinkResolution<Bot, ExecutionHostId>, { kind: 'open' | 'missing' }>
): void {
  switch (resolution.kind) {
    case 'pick':
      // Ids are random per computer, so two that match can't be told apart from the link.
      toast.info(
        translate(
          'bots.deepLink.pick',
          'More than one computer has a bot for this link: {{hosts}}. Open it from the sidebar.',
          { hosts: hostNames(resolution.matches.map((match) => match.hostId)) }
        )
      )
      return
    case 'unreachable':
      sayUnreachable(resolution.hostIds)
      return
    case 'update-needed':
      toast.info(
        translate(
          'bots.deepLink.updateNeeded',
          'Update OneTox on {{hosts}} to open this bot here.',
          {
            hosts: hostNames(resolution.hostIds)
          }
        )
      )
  }
}

/** An agent's link to its tracked work: that item in its bot's Items tab, on whichever computer
 *  lists the bot. Anyone else's OneTox has no such bot: only its owner can open it. */
export function openBotLinkItem(botId: string, number: number): Promise<void> {
  // A newer navigation cancels it as it does a thread link, so a late read can't pull focus back.
  return runBotThreadOpen(JSON.stringify([botId, 'item', number]), (signal) =>
    openLinkedItem(botId, number, signal)
  )
}

async function openLinkedItem(botId: string, number: number, signal: AbortSignal): Promise<void> {
  await refreshBots()
  const resolution = resolveBotLink(botId, botLinkHostAnswers())
  if (signal.aborted) {
    return
  }
  if (resolution.kind === 'missing') {
    toast.info(
      translate(
        'bots.deepLink.itemNotOwner',
        "This work is tracked in its owner's OneTox. Only the agent's owner can open it."
      )
    )
    return
  }
  if (resolution.kind !== 'open') {
    sayNotOpened(resolution)
    return
  }
  const { bot } = resolution.match
  // Its home must be in the catalog before its page can open (as openBotHomeTab loads it).
  await useAppStore
    .getState()
    .fetchFolderWorkspaces({ runtimeEnvironmentId: runtimeTargetEnvironmentId(botTarget(bot)) })
  const outcome = await openBotItemNumber({ bot, group: false }, number, openBotHome, {
    always: bot,
    signal
  })
  sayBotItemNotOpened(outcome, bot.hostId)
}

/** Why an item link opened nothing, when it didn't. */
export function sayBotItemNotOpened(outcome: BotItemNumberOpen, hostId: ExecutionHostId): void {
  if (outcome === 'missing') {
    toast.info(translate('bots.deepLink.itemMissing', "That item isn't on this computer."))
  } else if (outcome === 'unreachable') {
    sayUnreachable([hostId])
  }
}
