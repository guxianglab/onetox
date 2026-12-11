import type { AgentHookSource } from './transport/agent-hook-relay'

export const HOOK_SOURCE_BY_PATHNAME: Readonly<Record<string, AgentHookSource>> = Object.freeze({
  '/hook/claude': 'claude',
  '/hook/codex': 'codex',
  '/hook/antigravity': 'antigravity',
  '/hook/opencode': 'opencode',
  '/hook/opencode2': 'opencode2',
  '/hook/dsh': 'dsh'
})

export function resolveHookSource(pathname: string): AgentHookSource | null {
  return HOOK_SOURCE_BY_PATHNAME[pathname] ?? null
}

/** Extract the pathname for ordinary origin-form hook URLs without allocating a URL instance. */
export function hookPathname(url: string | undefined): string {
  if (!url || url === '/') {
    return '/'
  }
  if (
    url.charCodeAt(0) === 47 &&
    url.charCodeAt(1) !== 47 &&
    !url.includes('#') &&
    !url.includes('\\') &&
    !url.includes('/.') &&
    !url.includes('%') &&
    url.trim() === url
  ) {
    const queryIndex = url.indexOf('?')
    return queryIndex === -1 ? url : url.slice(0, queryIndex)
  }
  return new URL(url, 'http://127.0.0.1').pathname
}
