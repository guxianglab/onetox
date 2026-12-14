import { expect, it, vi } from 'vitest'
import { testOrcaSessionId } from '../../../../../../../shared/agent-session/identity/orca-session-address-test-fixture'
import { refuse } from '../../../../../../../shared/agent-session/failures/agent-session-wire-refusals'
import { agentSessionConversationView } from '../../../../../../../shared/agent-session/lifecycle/leases/agent-session-conversation-view'
import {
  agentSessionLeaseFixture,
  agentSessionRecordFixture
} from '../../../../../../../shared/agent-session/lifecycle/records/agent-session-record.test-fixture'
import type { GlobalSettings } from '../../../../../../../shared/settings/global-settings-types'
import type { TuiAgent } from '../../../../../../../shared/agent-launch/catalog/tui-agent'
import type { StructuredAgentSessionHost } from '../../../../../../native-chat/agent-session-wire/host/structured-agent-session-host'
import { setStructuredAgentSessionHost } from '../../../../../../native-chat/agent-session-wire/host/structured-agent-session-registry'
import { structuredAgentRuntimeMetadata } from '../../../../../agent-session/installation/structured-agent-runtime-metadata'
import '../../../../../orchestration/db/contract-constants'
import '../../../../../orchestration/db/messages/mailbox-routing-page'
import '../../../../../orchestration/db/dispatch-row-writer'
import '../../../../../orchestration/db/attempt-outcome-projection'
import { createWorkerReleaseFixture } from '../release/worker-release.test-fixture'
import { startWorker } from '../worker-start-method'

const SESSION = testOrcaSessionId('7d2e4a1b-9c3f-4e8a-8b12-3f4a5b6c7d8e')
const WORKSPACE = 'repo::worktree'

type Scenario = {
  name: string
  agent: TuiAgent
  model?: string
  effort?: string
  settings: Partial<
    Pick<
      GlobalSettings,
      'nativeChatSessionOptions' | 'nativeChatPermissionMode' | 'agentLaunchChoices'
    >
  >
  expected: Record<string, string>
}

it.each<Scenario>([
  {
    name: 'DSH --model and --effort seed structured chat workers directly',
    agent: 'dsh',
    model: 'deepseek-official/deepseek-v4-flash',
    effort: 'max',
    settings: {
      nativeChatPermissionMode: 'full-access'
    },
    expected: {
      model: 'deepseek-official/deepseek-v4-flash',
      effort: 'max',
      permissionMode: 'full-access'
    }
  }
])('$name', async (scenario) => {
  const { db, runtime } = createWorkerReleaseFixture()
  const record = {
    ...agentSessionRecordFixture(agentSessionLeaseFixture({ sessionId: SESSION })),
    provider: scenario.agent
  }
  const create = vi.fn<StructuredAgentSessionHost['create']>().mockResolvedValue({
    ok: false,
    refusal: refuse(
      'agent_session_operation_invalid',
      { reason: 'requestMalformed' },
      'Test stops at chat creation.'
    )
  })
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the stub supplies only the settings read by worker and chat seeding.
  vi.spyOn(runtime, 'requireStore').mockReturnValue({
    getSettings: () => ({
      ...scenario.settings,
      nativeChatProviders: { [scenario.agent]: true }
    })
  } as never)
  vi.spyOn(runtime, 'getStructuredAgentSessionCreateSupport').mockResolvedValue({ supported: true })
  vi.spyOn(runtime, 'ensureStructuredAgentSessionHost').mockResolvedValue()
  vi.spyOn(runtime, 'resolveStructuredAgentSessionCreateIntent').mockImplementation(
    async ({ envelope, agent: provider }) => ({
      envelope: { ...envelope, expectedRuntimeFence: null, payloadFingerprint: '' },
      provider,
      agent: provider,
      runtimeKind: 'native',
      location: { ...record.location, workspaceId: WORKSPACE },
      accountHome: record.accountHome,
      options: runtime.structuredAgentSessionLaunchSeedOptions(provider)
    })
  )
  const host = {
    create,
    captureAgentStartDestination: () => null,
    publishBackgroundTasks: () => {},
    reads: { childLaunchPermissionMode: () => undefined },
    deps: {
      adapter: {
        runningPermissionMode: () => undefined,
        permissionModeRequiresAcquisition: () => false
      },
      store: {
        getRecord: (id: string) => (id === SESSION ? record : null),
        getConversation: (id: string) =>
          id === SESSION ? agentSessionConversationView(record) : null,
        listConversations: () => [agentSessionConversationView(record)],
        getOperationRow: () => null
      },
      agents: {
        definition: (provider: string) =>
          structuredAgentRuntimeMetadata(provider)?.definition ?? null
      }
    }
  }
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the stub ends the launch at host create and supplies the reads made before it.
  setStructuredAgentSessionHost(host as never)
  try {
    const receipt = await startWorker(
      {
        from: 'term_coord',
        spec: 'Do work',
        agent: scenario.agent,
        ...(scenario.model ? { model: scenario.model } : {}),
        ...(scenario.effort ? { effort: scenario.effort } : {})
      },
      { runtime }
    )
    expect(receipt).toMatchObject({ mode: { mode: 'structured' } })
    expect(create).toHaveBeenCalledTimes(1)
    expect(create.mock.lastCall?.[1].options).toEqual(scenario.expected)
  } finally {
    setStructuredAgentSessionHost(null)
    db.close()
    vi.restoreAllMocks()
  }
})
