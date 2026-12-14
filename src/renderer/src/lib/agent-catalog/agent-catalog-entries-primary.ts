import { translate } from '@/i18n/i18n'
import type { AgentCatalogEntry } from './agent-catalog'

/** Keep first-party entries separate from the community tail to stay within module budgets; buildAgentCatalogEntries preserves their order. */
export function primaryAgentCatalogEntries(): AgentCatalogEntry[] {
  return [
    {
      id: 'opencode2',
      label: translate('auto.lib.agent.catalog.opencode2_label', 'OpenCode 2'),
      cmd: 'opencode2',
      homepageUrl: 'https://opencode.ai/v2/docs/'
    },
    {
      id: 'opencode',
      label: translate('auto.lib.agent.catalog.e7a4ca5103', 'OpenCode'),
      cmd: 'opencode',
      homepageUrl: 'https://opencode.ai/docs/cli/'
    },
    {
      id: 'dsh',
      label: translate('auto.lib.agent.catalog.dsh_label', 'DeepSeek Harness'),
      cmd: 'dsh-tui',
      searchAliases: ['deepseek', 'dsh', 'dst', 'deepseek harness'],
      homepageUrl: 'https://deepseek-harness.github.io/deepseek-harness/'
    }
  ]
}
