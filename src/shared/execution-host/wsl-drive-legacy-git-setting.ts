/**
 * Pre-rollout WSL-drive repos kept on stable's Git split. No current build writes the list;
 * it survives in old profiles, so the route keeps honoring it instead of flipping their Git.
 */
export type WslDriveLegacyGitSetting = {
  wslDriveLegacyGitRepoIds?: readonly string[]
}

export function isWslDriveLegacyGitRepo(
  settings: WslDriveLegacyGitSetting | null | undefined,
  repoId: string
): boolean {
  const ids = settings?.wslDriveLegacyGitRepoIds
  return Array.isArray(ids) && ids.includes(repoId)
}
