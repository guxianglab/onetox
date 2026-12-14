import { hasAppEnvironment } from '../../../../shared/app-lifecycle/app-environment'
import { getManagedDataAccountService } from '../../../managed-data-accounts/service'
import type {
  ClaudeAccountSelectResult,
  ClaudeAccountSignIn,
  ClaudeRateLimitAccountsState,
  ClaudeSignInRequest,
  CodexRateLimitAccountsState,
  ManagedDataAccountProvider,
  ManagedDataAccountsState
} from '../../../../shared/agent-accounts/managed-account-types'
import type {
  HostAccountSignInChannel,
  HostAccountSignInProvider,
  HostAccountSignInStatus
} from '../../../../shared/agent-accounts/host-account-sign-in-types'
import type {
  CodexRateLimitResetOutcome,
  RuntimeTargetUsageProvider
} from '../../../../shared/agent-usage/rate-limits/rate-limit-types'
import type { CommitMessageAgentEnvironmentResolvers } from '../../../text-generation/execution/commit-message-agent-environment'
import {
  ACCOUNTS_MANAGED_BY_DESKTOP_ERROR_CODE,
  hostAccountsManagedByDesktopMessage,
  type HostAccountLaunchEnv
} from '../../../../shared/agent-launch/startup/host-account-launch-env'
import type { HostClaudeProfileRefresh } from './host-claude-profile-refresh'
import { HostAccountLaunchEnvState } from './host-account-launch-env-state'
import { subscribeRuntimeAccountChanges } from './runtime-account-change-subscription'
import {
  readRuntimeAccountsSnapshot,
  readStreamDataAccountsSnapshot,
  type RuntimeAccountsStreamSnapshot
} from './runtime-account-snapshot'
import type { ManagedAccountNameProvider } from '../../../../shared/agent-accounts/managed-account-display-names'
import type { AccountsSnapshot, RuntimeAccountServices } from './runtime-account-services'

export type CodexRateLimitResetRpcResult = {
  scope: unknown
  snapshot: AccountsSnapshot
} & (
  | { outcome: CodexRateLimitResetOutcome }
  | {
      status: 'rejectedBeforeProvider'
      retryDisposition: 'discardAttempt'
      reason: string
    }
)

export class RuntimeAccountController {
  private services: RuntimeAccountServices | null = null
  private commitMessageAgentEnvironment: CommitMessageAgentEnvironmentResolvers | null = null
  private readonly hostAccounts = new HostAccountLaunchEnvState(() => this.services !== null)

  setServices(services: RuntimeAccountServices): void {
    this.services = services
  }

  setCommitMessageAgentEnvironment(resolvers: CommitMessageAgentEnvironmentResolvers): void {
    this.commitMessageAgentEnvironment = resolvers
  }

  getCommitMessageAgentEnvironment(): CommitMessageAgentEnvironmentResolvers | undefined {
    return this.commitMessageAgentEnvironment ?? this.hostAccounts.commitMessageAgentEnvironment()
  }

  /** Refused where this host has account services of its own: they already decide every launch. */
  setHostLaunchEnv(launchEnv: HostAccountLaunchEnv): void {
    this.hostAccounts.setHostLaunchEnv(launchEnv)
  }

  /** orcad's store: starts from the last pushed env, so launches before a reconnect keep it. */
  restoreHostLaunchEnv(
    saved: HostAccountLaunchEnv | null,
    persist: (launchEnv: HostAccountLaunchEnv) => void,
    options: { expectDesktopPush?: boolean; refreshClaudeProfile?: HostClaudeProfileRefresh } = {}
  ): void {
    this.hostAccounts.restoreHostLaunchEnv(saved, persist, options)
  }

  /** Before a launch for `agent` this host starts: the first account push. */
  prepareHostAgentLaunch(agent: string | null | undefined): Promise<void> {
    return this.hostAccounts.prepareHostAgentLaunch(agent)
  }

  /** The desktop-selected account env for a process `agent` starts here; empty when none. */
  hostLaunchEnvFor(agent: string | null | undefined): Readonly<Record<string, string>> {
    return this.hostAccounts.hostLaunchEnvFor(agent)
  }

  usageRateLimits(): null {
    return null
  }

  requireUsageRateLimits(): never {
    throw new Error('Usage rate limits are not available in this build')
  }

  getClaudeConfigDirectory(_target?: unknown): string | null {
    return null
  }

  getClaudeAccountsSnapshot(): ClaudeRateLimitAccountsState {
    throw new Error('Claude accounts are not supported in this build')
  }

  async readClaudeAccountsAsync(): Promise<ClaudeRateLimitAccountsState | undefined> {
    return undefined
  }

  async getSnapshot(): Promise<AccountsSnapshot> {
    const { snapshot } = await readRuntimeAccountsSnapshot(this.requireServices(), () =>
      this.dataAccountsSnapshot()
    )
    return snapshot
  }

  async getStreamSnapshot(): Promise<RuntimeAccountsStreamSnapshot> {
    return readRuntimeAccountsSnapshot(this.requireServices(), readStreamDataAccountsSnapshot)
  }

  dataAccountsSnapshot(): Pick<AccountsSnapshot, 'opencode'> {
    if (!hasAppEnvironment()) {
      return {}
    }
    const service = getManagedDataAccountService()
    return { opencode: service.list('opencode') }
  }

  addDataFromHome(
    provider: ManagedDataAccountProvider,
    sourceDataHome: string,
    label: string
  ): Promise<ManagedDataAccountsState> {
    return getManagedDataAccountService().add(provider, sourceDataHome, label)
  }

  selectData(
    provider: ManagedDataAccountProvider,
    accountId: string | null
  ): Promise<ManagedDataAccountsState> {
    return getManagedDataAccountService().select(provider, accountId)
  }

  removeData(
    provider: ManagedDataAccountProvider,
    accountId: string
  ): Promise<ManagedDataAccountsState> {
    return getManagedDataAccountService().remove(provider, accountId)
  }

  async refreshForMobile(
    _displayedAccounts?: readonly RuntimeTargetUsageProvider[]
  ): Promise<void> {}

  async refreshForMobileSubscriber(): Promise<void> {}

  async selectClaude(
    _accountId: string | null,
    _options: Record<string, unknown> = {}
  ): Promise<ClaudeAccountSelectResult> {
    throw new Error('Claude accounts are not supported in this build')
  }

  selectCodex(_accountId: string | null): Promise<CodexRateLimitAccountsState> {
    return Promise.reject(new Error('Codex accounts are not supported in this build'))
  }

  hostAccountSelection(_provider: 'claude' | 'codex'): undefined {
    return undefined
  }

  selectCodexForTarget(
    _accountId: string | null,
    _target: unknown
  ): Promise<CodexRateLimitAccountsState> {
    return Promise.reject(new Error('Codex accounts are not supported in this build'))
  }

  async consumeCodexResetCredit(
    _idempotencyKey: string,
    _expectedScope: unknown
  ): Promise<CodexRateLimitResetRpcResult> {
    throw new Error('Codex accounts are not supported in this build')
  }

  removeClaude(_accountId: string): Promise<ClaudeRateLimitAccountsState> {
    return Promise.reject(new Error('Claude accounts are not supported in this build'))
  }

  beginClaudeSignIn(_request: ClaudeSignInRequest): Promise<ClaudeAccountSignIn> {
    return Promise.reject(new Error('Claude accounts are not supported in this build'))
  }

  finishClaudeSignIn(
    _signIn: Omit<ClaudeAccountSignIn, 'configDir'>
  ): Promise<ClaudeRateLimitAccountsState> {
    return Promise.reject(new Error('Claude accounts are not supported in this build'))
  }

  cancelClaudeSignIn(_signIn: Omit<ClaudeAccountSignIn, 'configDir'>): Promise<void> {
    return Promise.resolve()
  }

  async runHostSignIn(
    _provider: HostAccountSignInProvider,
    _channel: HostAccountSignInChannel,
    _accountId?: string
  ): Promise<Pick<HostAccountSignInStatus, 'claude' | 'codex'>> {
    throw new Error('Host account sign-in is not supported in this build')
  }

  removeCodex(_accountId: string): Promise<CodexRateLimitAccountsState> {
    return Promise.reject(new Error('Codex accounts are not supported in this build'))
  }

  renameAccount(_provider: ManagedAccountNameProvider, _id: string, _name: string | null): never {
    throw new Error('Account renaming is not supported in this build')
  }

  addCodexFromHome(
    _sourceHome: string,
    _target?: { runtime?: 'host' | 'wsl'; wslDistro?: string | null }
  ): Promise<CodexRateLimitAccountsState> {
    return Promise.reject(new Error('Codex accounts are not supported in this build'))
  }

  onChanged(listener: (snapshot: RuntimeAccountsStreamSnapshot) => void): () => void {
    return subscribeRuntimeAccountChanges(
      this.requireServices(),
      {
        stream: () => this.getStreamSnapshot(),
        dataAccounts: readStreamDataAccountsSnapshot
      },
      listener
    )
  }

  private requireServices(): RuntimeAccountServices {
    if (!this.services) {
      throw this.hostAccounts.current
        ? Object.assign(
            new Error(hostAccountsManagedByDesktopMessage(this.hostAccounts.current.wslDistro)),
            { code: ACCOUNTS_MANAGED_BY_DESKTOP_ERROR_CODE }
          )
        : new Error('Account services are not configured on this runtime')
    }
    return this.services
  }
}
