import { getAgentSessionOptionLaunchCatalog } from '../../agent-session/options/agent-session-option-catalog'
import type { AgentChoiceCliForm } from '../choices/agent-launch-choices'
import type { AgentPermissionChoice } from './tui-agent-permission-choice'
import { agentRequiredValueOptions } from '../../agent-session/options/launch/agent-session-option-agent-args'
import { agentPermissionArgs, agentPermissionChoices } from './tui-agent-permission-choice'
import { tokenizeStartupCommand, type AgentStartupShell } from '../startup/tui-agent-startup-shell'
import type { TuiAgent } from '../catalog/tui-agent'

export const PERMISSION_LAUNCH_GRAMMARS: readonly AgentStartupShell[] = [
  'posix',
  'powershell',
  'cmd'
]

function words(text: string): string[] {
  const parsed = tokenizeStartupCommand(text, 'posix')
  return parsed.ok ? parsed.tokens : []
}

export function optionName(agent: TuiAgent, token: string): string {
  if (agent === 'dsh' && /^-m.+/.test(token)) {
    return token.slice(0, 2)
  }
  return token.split('=', 1)[0]
}

type PermissionOptionInventory = {
  values: Set<string>
  carriers: Set<string>
  switches: Set<string>
}
export function permissionOptionInventory(agent: TuiAgent): PermissionOptionInventory {
  const forms = agentChoiceCliForms(agent)
  const recipes = agentPermissionChoices(agent).flatMap((choice) => {
    const tokens = words(agentPermissionArgs(agent, choice))
    return tokens.map((token, index) => ({ token, next: tokens[index + 1] }))
  })
  const carriers = new Set<string>()
  const values = new Set<string>()
  const switches = new Set<string>()
  for (const { token, next } of recipes) {
    if (!token.startsWith('-')) {
      continue
    }
    const name = optionName(agent, token)
    if (name !== '-c' && name !== '--config') {
      carriers.add(name)
    }
    if (token === name && next && !next.startsWith('-')) {
      values.add(name)
    } else {
      switches.add(name)
    }
  }
  for (const { form } of forms) {
    if (form.kind !== 'recipe') {
      form.names.forEach((name) => values.add(name))
    }
  }
  return { carriers, values, switches }
}

/** Bounded root-option ownership. Unknown regions stay uncertain, never rejected. */
export function analyzeAgentChoiceWords(
  agent: TuiAgent,
  tokens: readonly string[],
  inventory = permissionOptionInventory(agent)
) {
  const required = agentRequiredValueOptions(agent)
  const roles: string[] = []
  const optionIndices = new Set<number>()
  let uncertain = false
  let terminated = false
  const carrierIndices: number[] = []
  for (let index = 0; index < tokens.length; index += 1) {
    const token = tokens[index]
    if (terminated) {
      roles[index] = 'positional'
      continue
    }
    if (token === '--' && !uncertain) {
      roles[index] = 'terminator'
      terminated = true
      continue
    }
    const name = optionName(agent, token)
    const inline = token !== name
    const value = inline
      ? token.slice(name.length + (token[name.length] === '=' ? 1 : 0))
      : tokens[index + 1]
    const policy = inventory.carriers.has(name)
    if (policy) {
      carrierIndices.push(index)
    }
    const knownValue = inventory.values.has(name) || required.includes(name)
    const known = knownValue || inventory.carriers.has(name) || inventory.switches.has(name)
    roles[index] = uncertain || !known ? 'uncertain' : `option:${name}`
    if (!uncertain && known) {
      optionIndices.add(index)
    }
    if (!known) {
      uncertain = true
    }
    if (!knownValue || inline || uncertain) {
      continue
    }
    const consumesDash = required.includes(name)
    if (value === undefined || (!consumesDash && value.startsWith('-'))) {
      continue
    }
    roles[++index] = uncertain ? 'uncertain' : `value:${name}`
  }
  return { roles, optionIndices, carrier: carrierIndices.length > 0, carrierIndices }
}

export function agentArgsSetPermission(agent: TuiAgent, text: string | null | undefined): boolean {
  return PERMISSION_LAUNCH_GRAMMARS.some((grammar) => {
    const parsed = tokenizeStartupCommand(text ?? '', grammar)
    return parsed.ok && analyzeAgentChoiceWords(agent, parsed.tokens).carrier
  })
}

export function agentChoiceCliForms(agent: TuiAgent) {
  const catalog = getAgentSessionOptionLaunchCatalog(agent)
  const options = [
    ...(catalog?.unknownModelOptions ?? []),
    ...(catalog?.models.flatMap((model) => model.options) ?? [])
  ]
  const forms: { key: string; form: AgentChoiceCliForm }[] = (catalog?.modelApply.cli ?? []).map(
    (form) => ({ key: 'model', form })
  )
  for (const option of options) {
    for (const form of option.apply.cli ?? []) {
      if (
        !forms.some(
          (entry) => entry.key === option.id && JSON.stringify(entry.form) === JSON.stringify(form)
        )
      ) {
        forms.push({ key: option.id, form })
      }
    }
  }
  for (const value of agentPermissionChoices(agent)) {
    const recipe = words(agentPermissionArgs(agent, value))
    if (recipe.length) {
      forms.push({ key: 'permissionMode', form: { kind: 'recipe', words: recipe, value } })
    }
  }
  return forms
}

export function agentPermissionArgsForLaunch(
  agent: TuiAgent,
  choice: AgentPermissionChoice,
  text: string
): string | null {
  return choice === 'own'
    ? ''
    : agentArgsSetPermission(agent, text)
      ? null
      : agentPermissionArgs(agent, choice)
}
