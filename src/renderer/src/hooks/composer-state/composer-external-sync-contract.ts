import type { ComposerModel } from './composer-model'
export type ComposerExternalSyncState = {
  linkedItemLookupEffects: Pick<
    ComposerModel,
    'canPrefetchSelectedRepoWorkItems' | 'prefetchSshConnectedGeneration'
  >
}
