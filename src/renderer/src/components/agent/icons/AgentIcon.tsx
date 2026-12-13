import type React from 'react'
import type { TerminalAgent } from '../../../../../shared/agent-status/identity/terminal-agent'
import { cn } from '@/lib/class-names'
import { getAgentCatalog, getAgentLabel } from '../../../lib/agent-catalog/agent-catalog'
import { OpenCodeIcon, AgentLetterIcon } from './agent-icon-glyphs'
import { AGENT_FAVICON_ASSETS } from './agent-favicon-assets'

export function AgentIcon({
  agent,
  size = 14,
  className,
  monochrome = false
}: {
  agent: TerminalAgent | null | undefined
  size?: number
  className?: string
  monochrome?: boolean
}): React.JSX.Element {
  const mutedClass = monochrome ? cn('grayscale opacity-75', className) : className
  // Unknown identity gets a neutral glyph so panes cannot briefly display the wrong icon before hooks arrive.
  if (!agent) {
    return <AgentLetterIcon letter="?" size={size} className={className} />
  }
  if (agent === 'opencode' || agent === 'opencode2') {
    return <OpenCodeIcon size={size} className={className} />
  }
  const catalogEntry = getAgentCatalog().find((a) => a.id === agent)
  // Prefer bundled favicons for offline use and regions where Google’s service is unreachable (#8451).
  const iconAgent = agent === 'dsb' ? 'dsh' : agent
  const bundledFaviconUrl = AGENT_FAVICON_ASSETS[iconAgent]
  // Resolve src once so empty iconUrl cannot pass a truthy fallback guard yet render src="".
  const iconSrc = catalogEntry?.iconUrl ?? bundledFaviconUrl
  if (iconSrc) {
    return (
      <img
        src={iconSrc}
        width={size}
        height={size}
        className={mutedClass}
        alt=""
        aria-hidden
        style={{ borderRadius: 2 }}
      />
    )
  }
  // Enterprise hard-slim build: the Google favicon service fallback was removed; agents without a
  // bundled or configured icon render their initial letter offline.
  return (
    <AgentLetterIcon
      letter={getAgentLabel(agent).charAt(0).toUpperCase()}
      size={size}
      className={className}
    />
  )
}
