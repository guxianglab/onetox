import type * as Ssh2 from 'ssh2'

export function loadSsh2(): typeof Ssh2 {
  throw new Error('ssh2 is disabled in hard-slim builds')
}

export function preloadSsh2(): void {}
