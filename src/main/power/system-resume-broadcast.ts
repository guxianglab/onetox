import { BrowserWindow, powerMonitor } from 'electron'
import { publishSystemResume, publishSystemSuspend } from './system-power-lifecycle'

export const SYSTEM_RESUMED_CHANNEL = 'system:resumed'

type ResumeEventSource = Pick<NodeJS.EventEmitter, 'on' | 'off'>

type ResumeBroadcastWindow = {
  isDestroyed(): boolean
  webContents: { send(channel: string): void }
}

type SystemResumeBroadcastOptions = {
  resumeSource?: ResumeEventSource
  getWindows?: () => ResumeBroadcastWindow[]
}

// Renderers cannot observe OS wake directly, including through visibilitychange on Linux.
export function registerSystemResumeBroadcast(
  options: SystemResumeBroadcastOptions = {}
): () => void {
  const resumeSource: ResumeEventSource = options.resumeSource ?? powerMonitor
  const getWindows = options.getWindows ?? (() => BrowserWindow.getAllWindows())

  const onSuspend = (): void => {
    publishSystemSuspend()
  }

  const onResume = (): void => {
    publishSystemResume()
    for (const window of getWindows()) {
      if (!window.isDestroyed()) {
        window.webContents.send(SYSTEM_RESUMED_CHANNEL)
      }
    }
  }

  resumeSource.on('suspend', onSuspend)
  resumeSource.on('resume', onResume)
  return () => {
    resumeSource.off('suspend', onSuspend)
    resumeSource.off('resume', onResume)
  }
}
