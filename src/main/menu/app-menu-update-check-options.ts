/** Payload of the menu's check-for-updates callback (was shared/updater/update-status-types). */
export type UpdateCheckOptions = {
  includePrerelease?: boolean
  includePerfPrerelease?: boolean
  localBuild?: true
}
