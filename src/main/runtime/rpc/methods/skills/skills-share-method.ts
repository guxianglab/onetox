import { defineMethod } from '../../core'
import {
  AGENT_SKILL_SHARING_UNSUPPORTED_ENVIRONMENT_CODE,
  AgentSkillShareRequestSchema,
  AgentSkillSharingError
} from '../../../../../shared/skills/sharing/agent-skill-sharing-contract'
import { discoverSkillsOnTarget } from '../../../../skills/discovery/skill-discovery-target'
import { resolveDiscoveryTarget } from './skills-discovery-target'

export const SKILLS_SHARE_METHOD = defineMethod({
  name: 'skills.share',
  permission: 'skills-admin',
  share: 'not-shared',
  params: AgentSkillShareRequestSchema,
  handler: async (params, { runtime, signal, clientKind }) => {
    runtime.assertAgentSkillSharingAllowed()
    if (clientKind !== undefined) {
      throw new AgentSkillSharingError(
        AGENT_SKILL_SHARING_UNSUPPORTED_ENVIRONMENT_CODE,
        'Publishing skills through a paired client is not supported. Run the command from OneTox on the machine that stores the skills.'
      )
    }
    const resolvedTarget = await resolveDiscoveryTarget(params.target ?? {}, runtime)
    if (resolvedTarget.kind !== 'native-host') {
      throw new AgentSkillSharingError(
        AGENT_SKILL_SHARING_UNSUPPORTED_ENVIRONMENT_CODE,
        'Publishing skills from a forwarded session is not supported yet. Run the command from OneTox on the machine that stores the skills.'
      )
    }
    const discovered = await discoverSkillsOnTarget(resolvedTarget, runtime.listRepos(), {
      providerRootOverrides: await runtime.resolveSkillDiscoveryProviderRoots(resolvedTarget),
      refresh: true
    })
    return runtime.publishDiscoveredSkillsFromAgent(params, discovered.skills, signal)
  }
})
