import { titleHasAgentName } from './agent-name-token-match'
import { stripLeadingAgentTitleDecorationOrEmpty } from './agent-title-decoration'
import type { TerminalAgent } from '../identity/terminal-agent'

const NAME_TOKENS: readonly (readonly [string, TerminalAgent])[] = [['opencode', 'opencode']]

const WINDOWS_LAUNCHER_SUFFIX_RE = /\.(?:exe|cmd|bat|ps1)$/i

export function namesIn(text: string): TerminalAgent[] {
  const found = new Set<TerminalAgent>()
  for (const [token, agent] of NAME_TOKENS) {
    if (titleHasAgentName(text, token)) {
      found.add(agent)
    }
  }
  return [...found]
}

function stripBareNameDecoration(text: string): string {
  return text
    .trim()
    .replace(/^[^\p{L}\p{N}]+/u, '')
    .replace(/[^\p{L}\p{N}]+$/u, '')
}

function agentForBareName(text: string): TerminalAgent | null {
  const trimmed = text.trim()
  if (!trimmed || /[\\/]/.test(trimmed)) {
    return null
  }
  const stripped = stripBareNameDecoration(trimmed)
  const bareToken = stripped.replace(WINDOWS_LAUNCHER_SUFFIX_RE, '')
  const names = namesIn(bareToken)
  // Require the whole remainder to be the name; task phrases and hyphenated directories cannot anchor identity.
  return names.length === 1 && /^[\p{L}\p{N}]+$/u.test(bareToken) ? names[0] : null
}

export function agentForWholeTitle(text: string): TerminalAgent | null {
  const trimmed = text.trim()
  if (!trimmed || /[\\/]/.test(trimmed)) {
    return null
  }
  const stripped = stripBareNameDecoration(trimmed)
  if (!WINDOWS_LAUNCHER_SUFFIX_RE.test(stripped)) {
    return null
  }
  return agentForBareName(stripped)
}

export function agentForOwnerSuffix(text: string): TerminalAgent | null {
  return agentForBareName(text)
}

const NATIVE_PAYLOAD_RE = /(?::\s+[\s\S]*|\s*[\u2013\u2014]\s*[\s\S]*)$/
const NATIVE_STATUS_RE =
  /(?:\s+(?:(?:ready|idle|done|working|thinking|running|waiting|permission)|\[(?:ready|idle|done|working|thinking|running|waiting|permission)\])|\s+-\s+action required)$/i

/** Only payload delimiters consume later pipes; bare names/statuses still require the full frame. */
export function agentForNamedTitlePrefix(text: string): TerminalAgent | null {
  const undecorated = stripLeadingAgentTitleDecorationOrEmpty(text).trim()
  const match = NATIVE_PAYLOAD_RE.exec(undecorated)
  return match ? agentForNativeName(undecorated.slice(0, match.index)) : null
}

/** Inspect one disjoint header, preserving shell host/cwd syntax without admitting colon task prose. */
export function isNeutralAgentTitleWrapper(header: string): boolean {
  // ASCII activity tokens include trailing whitespace, so classify before right trimming.
  const lexical = header.trimStart()
  if (stripLeadingAgentTitleDecorationOrEmpty(lexical) !== lexical) {
    return false
  }
  const trimmed = lexical.trim()
  return (
    !trimmed.includes(':') ||
    /^(?:[^\s@:[\]]+@(?:\[[^\]]+\]|[^\s:]+)|\[[^\]\s]+@[^\]\s]+\]):\s*(?:[~/]|[A-Za-z]:[\\/])/.test(
      trimmed
    ) ||
    /^[A-Za-z]:[\\/]/.test(trimmed)
  )
}

/** Native frames identify an agent by a complete name, a named status, or a name before task text. */
export function agentForNativeFrame(text: string): TerminalAgent | null {
  const undecorated = stripLeadingAgentTitleDecorationOrEmpty(text).trim()
  const frameName = NATIVE_PAYLOAD_RE.test(undecorated)
    ? undecorated.replace(NATIVE_PAYLOAD_RE, '')
    : undecorated.replace(NATIVE_STATUS_RE, '')
  if (!frameName || /[|>\\/]/.test(frameName)) {
    return null
  }
  return agentForNativeName(frameName)
}

function agentForNativeName(text: string): TerminalAgent | null {
  const normalized = text.replace(WINDOWS_LAUNCHER_SUFFIX_RE, '').toLowerCase()
  if (normalized === 'opencode2') {
    return normalized
  }
  const agent = agentForBareName(text)
  return agent && NAME_TOKENS.some(([, native]) => native === agent) ? agent : null
}

/** Shell auto-titles keep arguments as content owned by the command-position name. */
export function agentForShellCommand(text: string): TerminalAgent | null {
  if (text.trim() !== stripLeadingAgentTitleDecorationOrEmpty(text) || /[|>]/.test(text)) {
    return null
  }
  const command = /^(\S+)\s+(?!\[)\S[\s\S]*$/.exec(text.trim())
  return command ? agentForNativeName(command[1]) : null
}

