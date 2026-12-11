import { app } from 'electron'
import { applyGpuFallbackCommandLineSwitches } from './gpu-fallback-switches'
import { readActiveGpuFallbackMarker } from './gpu-fallback-marker'
import { mainProcessState as state, gpuFallbackEnvironment } from '../main-process-state'
import { noteGpuInfoUpdate } from '../../diagnostics/gpu-process-activity'
import { createGpuAccelerationAboutPanelOptions } from '../../menu/gpu-acceleration-about-panel'

export function updateGpuAccelerationAboutPanel(): void {
  app.setAboutPanelOptions(
    createGpuAccelerationAboutPanelOptions({
      appName: app.name,
      appVersion: app.getVersion(),
      platform: process.platform,
      gpuFallbackActive: state.gpuFallbackActiveThisLaunch,
      gpuFeatureStatus: state.gpuFeatureStatus
    })
  )
}

// Apply before ready for hardware-acceleration selection; Windows desktop only.
export function maybeApplyGpuFallbackForThisLaunch(): void {
  if (state.isServeMode || process.platform !== 'win32') {
    return
  }
  const marker = readActiveGpuFallbackMarker(app.getPath('userData'), gpuFallbackEnvironment())
  if (!marker) {
    return
  }
  state.activeGpuFallbackMarker = marker
  app.disableHardwareAcceleration()
  applyGpuFallbackCommandLineSwitches(app.commandLine, process.platform)
  state.gpuFallbackActiveThisLaunch = true
}

export function registerGpuLifecycleHandlers(): void {
  app.on('gpu-info-update', () => {
    noteGpuInfoUpdate()
    state.gpuFeatureStatus = app.getGPUFeatureStatus()
    if (app.isReady()) {
      updateGpuAccelerationAboutPanel()
    }
  })
}
