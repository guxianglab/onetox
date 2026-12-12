import { normalizeGitHubRemoteHost } from './git-remote-host-alias'
import type { GitHubRepositoryIdentity } from '../../source-control/hosted-review/repository-identity'

// HTTP ports identify API endpoints; SSH, git, and teleport ports are transport-only.
function hostFromRemoteUrl(url: URL): string {
  const protocol = url.protocol.toLowerCase()
  return protocol === 'http:' || protocol === 'https:' ? url.host : url.hostname
}

function parseRemoteUrlPath(path: string): Pick<GitHubRepositoryIdentity, 'owner' | 'repo'> | null {
  const parts = path.replace(/^\/+/, '').replace(/\/+$/, '').split('/')
  if (parts.length !== 2) {
    return null
  }
  const [owner, repoWithSuffix] = parts
  const repo = repoWithSuffix.replace(/\.git$/i, '')
  if (!owner || !repo) {
    return null
  }
  return { owner, repo }
}

/** SCP-style / ssh:// / git+ssh:// remotes may use an OpenSSH Host alias. */
function remoteUrlUsesSshTransport(remoteUrl: string): boolean {
  const trimmed = remoteUrl.trim().toLowerCase()
  return (
    isScpStyleRemote(trimmed) || trimmed.startsWith('ssh://') || trimmed.startsWith('git+ssh://')
  )
}

/** SSH certificate users can be org-<id>, not just git. */
function isScpStyleRemote(remoteUrl: string): boolean {
  return /^[^@\s/:]+@[^:\s/]+:[^\s]+$/.test(remoteUrl)
}

/** git also reads a user-less `host:owner/repo` (e.g. `github:owner/repo`) as SSH to a Host alias. */
export function userlessScpHost(remoteUrl: string): string | null {
  return /^([^@\s/:]+):(?!\/\/)\S+$/.exec(remoteUrl.trim())?.[1] ?? null
}

/** SSH transport host as written, preserving SCP alias case. */
function rawSshTransportHost(remoteUrl: string): string | null {
  const trimmed = remoteUrl.trim()
  const scpMatch = trimmed.match(/^[^@\s/:]+@([^:]+):/i)
  if (scpMatch) {
    return scpMatch[1]
  }
  try {
    const url = new URL(trimmed)
    if (!['ssh:', 'git+ssh:'].includes(url.protocol.toLowerCase())) {
      return null
    }
    return url.hostname || null
  } catch {
    return null
  }
}

/** Non-default SSH host that may need OpenSSH alias expansion. */
export function sshConfigHostAlias(remoteUrl: string): string | null {
  if (!remoteUrlUsesSshTransport(remoteUrl)) {
    return null
  }
  const identity = parseRemoteIdentity(remoteUrl)
  if (!identity || identity.host === 'github.com') {
    return null
  }
  return rawSshTransportHost(remoteUrl) ?? identity.host ?? null
}

export function parseRemoteIdentity(remoteUrl: string): GitHubRepositoryIdentity | null {
  const trimmed = remoteUrl.trim()
  const sshMatch = trimmed.match(/^[^@\s/:]+@([^:]+):([^/]+)\/([^/]+?)(?:\.git)?$/i)
  if (sshMatch) {
    return { host: normalizeGitHubRemoteHost(sshMatch[1]), owner: sshMatch[2], repo: sshMatch[3] }
  }

  try {
    const url = new URL(trimmed)
    if (
      !['git:', 'git+ssh:', 'http:', 'https:', 'ssh:', 'teleport:'].includes(
        url.protocol.toLowerCase()
      )
    ) {
      return null
    }
    const path = parseRemoteUrlPath(url.pathname)
    return path ? { host: normalizeGitHubRemoteHost(hostFromRemoteUrl(url)), ...path } : null
  } catch {
    return null
  }
}
