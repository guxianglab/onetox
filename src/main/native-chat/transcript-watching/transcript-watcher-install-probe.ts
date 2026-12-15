import { transcriptFileStat } from '../transcript-filesystem/wsl-transcript-fs-access'

export async function transcriptWatcherPathIsInstallable(
  filePath: string,
  signal?: AbortSignal
): Promise<boolean> {
  try {
    await transcriptFileStat(filePath, 'exact', signal)
    return true
  } catch {
    return false
  }
}
