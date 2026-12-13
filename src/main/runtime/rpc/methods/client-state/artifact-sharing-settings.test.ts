import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { ORCHESTRATION_PERSON_APPROVALS_CLIENT_CAPABILITY } from '../../../../../shared/orchestration/orchestration-runtime-capabilities'
import { createDefaultLocalOrcaProfile } from '../../../../../shared/orca-profiles/orca-profiles'
import { ORCA_CLOUD_TEAM_POLICY_FLAGS } from '../../../../../shared/orca-profiles/orca-cloud-team-policy'
import { ArtifactCloudService } from '../../../../artifacts/artifact-cloud-service'
import { initializeActiveTeamProfile } from '../../../../orca-profiles/cloud-auth/active-team-capabilities'
import { Store } from '../../../../persistence/loading-store/store'
import {
  closeTestStores,
  createSqliteTestStore,
  readPersistedState
} from '../../../../persistence/persistence-test-harness'
import { OrcaRuntimeService } from '../../../orca-runtime'
import { RpcDispatcher } from '../../dispatcher'
import type { RpcCallerScope } from '../../callers/rpc-caller-scope'
import { CLIENT_UI_METHODS } from './client-ui'

vi.mock('electron', () => ({
  app: { getPath: () => tmpdir(), getVersion: () => '0.0.0-test', isPackaged: false },
  safeStorage: { isEncryptionAvailable: () => false }
}))

vi.mock('../../../../claude/agent-view/agent-view-service', () => ({
  getClaudeAgentViewService: () => ({ reconcile: async () => {} })
}))

const paired: RpcCallerScope = { kind: 'runtime-paired', grants: [] }
const patch = { artifactSharingEnabled: true }
let directory: string

beforeEach(() => {
  directory = mkdtempSync(join(tmpdir(), 'orca-artifact-sharing-'))
})

afterEach(async () => {
  initializeActiveTeamProfile(directory, createDefaultLocalOrcaProfile(1))(undefined)
  await closeTestStores()
  rmSync(directory, { recursive: true, force: true })
})

function makeHost() {
  const dataFile = join(directory, 'state.json')
  const store = createSqliteTestStore(Store, { dataFile })
  store.updateSettings({ artifactSharingEnabled: false })
  const runtime = new OrcaRuntimeService(store)
  return {
    runtime,
    startArtifacts: () =>
      runtime.setArtifactService(
        new ArtifactCloudService(
          directory,
          () => store.getSettings().artifactSharingEnabled === true
        )
      ),
    readPersistedGrant: () => {
      store.flushOrThrow()
      return readPersistedState(dataFile).settings.artifactSharingEnabled
    },
    call: (callerScope: RpcCallerScope, method: string, params?: unknown) =>
      new RpcDispatcher({ runtime, methods: CLIENT_UI_METHODS }).dispatch(
        { id: 'settings', authToken: 'test', method, params },
        {
          callerScope,
          pairedDeviceId: 'device-1',
          clientCapabilities: [ORCHESTRATION_PERSON_APPROVALS_CLIENT_CAPABILITY]
        }
      )
  }
}

it('obeys the receiving host team policy before persisting consent', async () => {
  const { startArtifacts, readPersistedGrant, call } = makeHost()
  startArtifacts()
  const cloud = {
    userId: 'user_1',
    cloudProfileId: 'cloud_1',
    email: 'member@example.test',
    linkedAt: 1,
    activeOrgId: 'org_1'
  }
  initializeActiveTeamProfile(directory, { ...createDefaultLocalOrcaProfile(1), cloud })({
    accessToken: 'access',
    refreshToken: 'refresh',
    expiresAt: 2,
    identity: cloud,
    capabilities: {
      flags: { team_settings: true, [ORCA_CLOUD_TEAM_POLICY_FLAGS.artifactSharing]: false },
      teamPolicy: { orgIds: ['org_1'] },
      refreshedAt: 1
    }
  })
  await expect(call(paired, 'settings.get')).resolves.toMatchObject({
    ok: true,
    result: { settings: { artifactSharingEnabled: false, artifactSharingBlockedByTeam: true } }
  })
  await expect(call(paired, 'settings.update', patch)).resolves.toMatchObject({
    ok: false,
    error: { message: 'Artifact sharing is turned off by your team.' }
  })
  expect(readPersistedGrant()).toBe(false)
})
