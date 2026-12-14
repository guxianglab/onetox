import type { TuiAgent } from '../../../shared/agent-launch/catalog/tui-agent'
import type { CommitMessageModelDiscoveryLocalOptions } from './commit-message-model-discovery'
import type { DiscoverCommitMessageModelsResult } from '../source-control-text-generation-types'

export type ModelDiscoveryCacheInput = {
  agentId: TuiAgent
  agentCommandOverride: string | undefined
  env: NodeJS.ProcessEnv | undefined
  options: CommitMessageModelDiscoveryLocalOptions
}

/** Runs the probe. The per-account host cache keyed on Codex's CODEX_HOME is gone with Codex. */
export function discoverModelsWithHostCache(
  input: ModelDiscoveryCacheInput,
  probe: () => Promise<DiscoverCommitMessageModelsResult>
): Promise<DiscoverCommitMessageModelsResult> {
  void input
  return probe()
}
