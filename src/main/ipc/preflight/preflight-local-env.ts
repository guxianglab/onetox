import { mergePersistedWindowsPath } from '../../pty/environment/windows-environment-path'

function stringOnlyProcessEnv(env: NodeJS.ProcessEnv): Record<string, string> {
  const result: Record<string, string> = {}
  for (const [key, value] of Object.entries(env)) {
    if (value !== undefined) {
      result[key] = value
    }
  }
  return result
}

export function buildLocalPreflightEnv(): Record<string, string> | undefined {
  const env = stringOnlyProcessEnv(process.env)
  if (process.platform !== 'win32') {
    return env
  }
  // The running app must merge persisted Windows PATH to see newly installed CLIs.
  mergePersistedWindowsPath(env)
  return env
}
