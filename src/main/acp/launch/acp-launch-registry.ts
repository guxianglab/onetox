import { join } from 'node:path'
import { OPENCODE_REACTIVE_ACP_DIALECT } from '../acp-dialects/opencode-dialect'
import { openCodeAcpAccountBinding } from '../../opencode/accounts/opencode-structured-account-home'
import { scrubOpenCodeAcpEnvironment } from '../../opencode/acp/opencode-acp-environment'
import { compareAppVersions } from '../../../shared/app-lifecycle/identity/app-version'
import { agentCliMinimumVersion } from '../../agent-launch/preflight/agent-cli-minimum-version'
import {
  OPENCODE_MODEL_LISTING_ARGS,
  parseOpenCodeModelListing
} from '../../opencode/model-launch/opencode-model-catalog-listing'
import { openCodeModelConfigFiles } from '../../opencode/model-launch/opencode-model-config-files'
import { readOpenCodeConfigModelEfforts } from '../../opencode/model-launch/opencode-config-model-efforts'
import { agentSessionSetupFor } from '../../../shared/agent-session/lifecycle/launch/agent-session-setup-commands'
import { loadOpenCodeSkillRoots } from './acp-skill-roots'
import { deliverOpenCodeInstructions } from './acp-instructions'
import { OPENCODE_SESSION_HISTORY } from '../../opencode/transcripts/opencode-session-history'
import { OPENCODE_TRANSCRIPT_IMPORT } from '../../opencode/transcripts/opencode-transcript-import'
import { assertOpenCodeCopyUsesLocalStore } from '../../../shared/agent-launch/startup/opencode-launch-command'
import { ANTIGRAVITY_LAUNCH_SPEC } from '../../antigravity/antigravity-acp-launch-spec'
import { DSH_LAUNCH_SPEC } from '../../dsh/dsh-acp-launch-spec'
import type { AcpLaunchSpec } from './acp-launch-contract'
import { OPENCODE_MINIMUM_VERSIONS, OPENCODE2_MINIMUM_VERSIONS } from './acp-minimum-versions'

// 1.x serves in-process; 2.x passes this environment to a private serve --stdio child.
function openCodeLaunchSpec(
  row: Pick<AcpLaunchSpec, 'agent' | 'command' | 'minimumVersions' | 'modelDiscovery'>
): AcpLaunchSpec {
  return {
    ...row,
    // No bypass flag; full access approves permission requests individually.
    args: () => ['acp'],
    // 1.x cannot answer ACP questions; 2.x ignores this guard and negotiates form support.
    env: { OPENCODE_CLIENT: 'acp', OPENCODE_ENABLE_QUESTION_TOOL: 'false' },
    scrubEnvironment: (env, inherited) => scrubOpenCodeAcpEnvironment(env, inherited),
    dialect: OPENCODE_REACTIVE_ACP_DIALECT,
    historyCatchUp: 'user-message-id',
    loginCommand: agentSessionSetupFor(row.agent)?.loginCommand ?? [],
    account: openCodeAcpAccountBinding(),
    installDirectories: ({ homePath }) => [join(homePath, '.opencode', 'bin')],
    modelConfigFiles: openCodeModelConfigFiles,
    modelConfigEfforts: readOpenCodeConfigModelEfforts,
    skillRoots: loadOpenCodeSkillRoots,
    instructions: deliverOpenCodeInstructions,
    compaction: true,
    assertCopyLaunchArgs: assertOpenCodeCopyUsesLocalStore,
    transcriptImport: OPENCODE_TRANSCRIPT_IMPORT,
    sessionHistory: OPENCODE_SESSION_HISTORY
  }
}

const OPENCODE_LAUNCH_SPEC = openCodeLaunchSpec({
  agent: 'opencode',
  command: 'opencode',
  minimumVersions: OPENCODE_MINIMUM_VERSIONS,
  // 1.x lists via CLI; 2.x requires a disposable session.
  modelDiscovery: {
    kind: 'command',
    args: OPENCODE_MODEL_LISTING_ARGS,
    parse: parseOpenCodeModelListing,
    listingNamesConfiguredModel: false,
    // 2.x and later reject `--verbose`, and their listings omit providers that report after startup.
    supportsVersion: (version) => compareAppVersions(version, '2.0.0') < 0,
    otherReleasesListInSession: true
  }
})

// opencode2 is the installer's 2.x alias; both names share accounts and history.
const OPENCODE2_LAUNCH_SPEC = openCodeLaunchSpec({
  agent: 'opencode2',
  command: 'opencode2',
  minimumVersions: OPENCODE2_MINIMUM_VERSIONS,
  modelDiscovery: { kind: 'session', listingNamesConfiguredModel: false }
})

export const ACP_LAUNCH_SPECS: readonly AcpLaunchSpec[] = [
  OPENCODE_LAUNCH_SPEC,
  OPENCODE2_LAUNCH_SPEC,
  ANTIGRAVITY_LAUNCH_SPEC,
  DSH_LAUNCH_SPEC
]

export function acpLaunchSpecFor(agent: string): AcpLaunchSpec | null {
  return ACP_LAUNCH_SPECS.find((spec) => spec.agent === agent) ?? null
}

/** True when the CLI meets the agent's launch floor and failed only Auto's higher version gate. */
export function acpAutoVersionFallbackAllowed(
  agent: string,
  installed: string,
  minimum: string
): boolean {
  const spec = acpLaunchSpecFor(agent)
  const autoMinimum = spec?.permissionModeConfig?.minimumVersion
  if (!autoMinimum || minimum !== autoMinimum) {
    return false
  }
  const launchMinimum = agentCliMinimumVersion(installed, spec.minimumVersions ?? [])
  return launchMinimum === null || compareAppVersions(installed, launchMinimum) >= 0
}
