import React from 'react'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { AgentIcon } from '@/components/agent/icons/AgentIcon'
import { getAgentLabel } from '@/lib/agent-catalog/agent-catalog'
import { useTranslate } from '@/i18n/use-translate'
import { isTuiAgent } from '../../../../../../shared/agent-launch/catalog/tui-agent-config'
import type { ChatAgentMemory } from '../../../../../../shared/diagnostics/process-stats-types'
import { MetricPair, RESOURCE_ROW_CLS, ResourceRowLead } from './resource-usage-metrics'

/** A workspace's chat rows; samples share each workspace's chat array, so unrelated updates skip them. */
export const ChatRows = React.memo(function ChatRows({
  chats,
  level
}: {
  chats: readonly ChatAgentMemory[]
  level: number
}): React.JSX.Element {
  return (
    <>
      {chats.map((chat) => (
        <ChatRow key={chat.agentSessionId} chat={chat} level={level} />
      ))}
    </>
  )
})

/** A chat agent and the processes running under it; it stops from the chat, so the row has no kill action. */
const ChatRow = React.memo(function ChatRow({
  chat,
  level
}: {
  chat: ChatAgentMemory
  level: number
}): React.JSX.Element {
  const t = useTranslate()
  const agent = isTuiAgent(chat.agent) ? chat.agent : null
  const agentLabel = agent ? getAgentLabel(agent) : chat.agent
  const name = chat.name?.trim() || agentLabel
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <div className={RESOURCE_ROW_CLS}>
          <ResourceRowLead level={level} icon={<AgentIcon agent={agent} size={12} />}>
            <span className="min-w-0 flex-1 truncate">{name}</span>
          </ResourceRowLead>
          <MetricPair cpu={chat.cpu} memory={chat.memory} secondary />
        </div>
      </TooltipTrigger>
      <TooltipContent side="top" sideOffset={4} className="z-[70] max-w-[320px]">
        {/* Why: truncated chat names need their full text; the second line says what the numbers cover. */}
        <div className="break-words font-medium">{name}</div>
        <div>
          {t(
            'resourceManager.chatRow.tooltip',
            '{{agent}} chat, including the processes running under it',
            { agent: agentLabel }
          )}
        </div>
      </TooltipContent>
    </Tooltip>
  )
})

/** Agent processes no single chat owns, such as a server several chats share. */
export function SharedAgentProcessesRow({
  usage
}: {
  usage: { cpu: number; memory: number }
}): React.JSX.Element {
  const t = useTranslate()
  return (
    <div className={RESOURCE_ROW_CLS}>
      <ResourceRowLead level={0}>
        <span className="min-w-0 flex-1 truncate text-muted-foreground">
          {t('resourceManager.sharedAgentProcesses', 'Shared agent processes')}
        </span>
      </ResourceRowLead>
      <MetricPair cpu={usage.cpu} memory={usage.memory} />
    </div>
  )
}

/** Embedded browser renderer processes separated from OneTox's own app renderer. */
export function BrowserProcessesRow({
  usage
}: {
  usage: { cpu: number; memory: number }
}): React.JSX.Element {
  const t = useTranslate()
  return (
    <div className={RESOURCE_ROW_CLS}>
      <ResourceRowLead level={0}>
        <span className="min-w-0 flex-1 truncate text-muted-foreground">
          {t('resourceManager.browserProcesses', 'Browser tabs')}
        </span>
      </ResourceRowLead>
      <MetricPair cpu={usage.cpu} memory={usage.memory} />
    </div>
  )
}
