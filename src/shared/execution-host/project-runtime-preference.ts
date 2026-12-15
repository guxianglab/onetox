export type LocalWindowsRuntimePreference = { kind: 'inherit-global' } | { kind: 'windows-host' }

export type GlobalWindowsRuntimeDefault = { kind: 'windows-host' }

export function normalizeProjectRuntimePreference(value: unknown): LocalWindowsRuntimePreference {
  if (!isRecord(value)) {
    return { kind: 'inherit-global' }
  }

  if (value.kind === 'windows-host') {
    return { kind: 'windows-host' }
  }

  // A project whose saved runtime was WSL now runs on the Windows host; the stored record is untouched.
  return { kind: 'inherit-global' }
}

/** A project with no saved runtime inherits the global default (now always the Windows host). */
export function getWorkspaceRuntimePreference(
  projectPreference: LocalWindowsRuntimePreference | undefined
): LocalWindowsRuntimePreference {
  return projectPreference ?? { kind: 'inherit-global' }
}

export function normalizeGlobalWindowsRuntimeDefault(_value: unknown): GlobalWindowsRuntimeDefault {
  // A stored WSL default reads back as the Windows host; the stored record is untouched.
  return { kind: 'windows-host' }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}
