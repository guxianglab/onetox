import type { TuiAgent } from '../../../../../shared/agent-launch/catalog/tui-agent'
import antigravityUrl from '../../../../../shared/agent-icons/antigravity.png?url'
import dshUrl from '../../../../../shared/agent-icons/dsh.png?url'
import opencodeUrl from '../../../../../shared/agent-icons/opencode.png?url'

export const AGENT_FAVICON_ASSETS: Partial<Record<TuiAgent, string>> = {
  opencode: opencodeUrl,
  opencode2: opencodeUrl,
  antigravity: antigravityUrl,
  dsh: dshUrl
}
