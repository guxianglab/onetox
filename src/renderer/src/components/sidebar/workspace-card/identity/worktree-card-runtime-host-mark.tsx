import React from 'react'
import { Server, ServerOff } from 'lucide-react'

import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useTranslate, type Translate } from '@/i18n/use-translate'
import {
  runtimeHostMarkState,
  type RuntimeHostMarkState
} from '@/runtime/hosts/connections/runtime-host-mark-state'

function markTooltip(state: RuntimeHostMarkState, hostLabel: string | null, t: Translate): string {
  const hostName = hostLabel ?? undefined
  switch (state) {
    case 'disconnected':
      return hostName
        ? t(
            'auto.components.sidebar.WorktreeCard.runtimeHostDisconnectedNamed',
            '{{hostName}} disconnected',
            { hostName }
          )
        : t('auto.components.sidebar.WorktreeCard.runtimeHostDisconnected', 'Server disconnected')
    case 'connected':
      return hostName
        ? t(
            'auto.components.sidebar.WorktreeCard.runtimeHostProjectNamed',
            'Project on {{hostName}}',
            {
              hostName
            }
          )
        : t('auto.components.sidebar.WorktreeCard.runtimeHostProject', 'Project on OneTox server')
  }
}

export function WorktreeCardRuntimeHostMark({
  disconnected,
  hostLabel
}: {
  disconnected: boolean
  hostLabel: string | null
}): React.JSX.Element {
  const t = useTranslate()
  const state = runtimeHostMarkState(disconnected ? 'disconnected' : 'connected')
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span className="shrink-0 inline-flex items-center" data-runtime-host-mark={state}>
          {/* This surface shows runtime state passively; reconnect controls belong to host management. */}
          {state === 'disconnected' ? (
            <ServerOff className="size-3 text-destructive" />
          ) : (
            <Server className="size-3 text-muted-foreground" />
          )}
        </span>
      </TooltipTrigger>
      <TooltipContent side="right" sideOffset={8}>
        {markTooltip(state, hostLabel, t)}
      </TooltipContent>
    </Tooltip>
  )
}
