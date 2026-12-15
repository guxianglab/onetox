export type LocalAgentRuntime = {
  runtime: 'host'
  label: string
}

export function getHostRuntimeLabel(): string {
  return navigator.userAgent.includes('Windows') ? 'Windows' : 'This device'
}

export function getSelectedAgentRuntime(): LocalAgentRuntime {
  return { runtime: 'host', label: getHostRuntimeLabel() }
}
