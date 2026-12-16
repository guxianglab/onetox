import { ipcMain, type IpcMainInvokeEvent, type WebContents } from 'electron'
import {
  BACKEND_CORE_IPC_INVOKE_CHANNELS,
  BACKEND_RUNTIME_CORE_IPC_INVOKE_METHOD,
  BACKEND_RUNTIME_UNAVAILABLE_CODE,
  type BackendCoreIpcInvokeChannel
} from '../../../shared/backend/backend-runtime-contract'
import { backendRoleMessages } from '../../backend-desktop/backend-supervisor-state'
import { abortWhenRendererGone } from '../renderer-requests/renderer-lifetime-abort'
import type { BackendRuntimeControlClient } from './backend-runtime-forwarding'

export type BackendCoreIpcForwarder = { register(): void; dispose(): void }

const PORT_DISCONNECTED_MESSAGE = 'OneTox disconnected. Try again after it reconnects.'

/** Forwards Row 7a IPC channels from Electron main to the backend utility process. */
export function createBackendCoreIpcForwarder(
  backend: BackendRuntimeControlClient,
  options: {
    trackSender: (sender: WebContents) => void
  }
): BackendCoreIpcForwarder {
  const { disconnected, startFailed, unavailableTimeout } = backendRoleMessages('runtime')
  const unavailableMessages = new Set([
    disconnected,
    startFailed,
    unavailableTimeout,
    PORT_DISCONNECTED_MESSAGE
  ])
  const activeControllers = new Set<AbortController>()

  const isCurrentRenderer = ({ sender, senderFrame }: IpcMainInvokeEvent): boolean =>
    !sender.isDestroyed() && senderFrame === sender.mainFrame

  const forwardInvoke = async (
    channel: BackendCoreIpcInvokeChannel,
    event: IpcMainInvokeEvent,
    args: unknown[]
  ): Promise<unknown> => {
    if (!isCurrentRenderer(event)) {
      throw new Error(`Core IPC call (${channel}) must originate from the current main frame`)
    }
    options.trackSender(event.sender)
    const controller = new AbortController()
    activeControllers.add(controller)
    const lifetime = abortWhenRendererGone(event.sender)
    const abortCall = (): void => controller.abort()
    lifetime.signal.addEventListener('abort', abortCall, { once: true })
    try {
      const result = await backend.callRuntimeControl(
        BACKEND_RUNTIME_CORE_IPC_INVOKE_METHOD,
        { channel, args, senderId: event.sender.id },
        controller.signal
      )
      return result
    } catch (error) {
      if (error instanceof Error && unavailableMessages.has(error.message)) {
        throw Object.assign(new Error(`${BACKEND_RUNTIME_UNAVAILABLE_CODE}: ${error.message}`), {
          code: BACKEND_RUNTIME_UNAVAILABLE_CODE
        })
      }
      throw error
    } finally {
      activeControllers.delete(controller)
      lifetime.signal.removeEventListener('abort', abortCall)
      lifetime.dispose()
    }
  }

  const removeHandlers = (): void => {
    for (const channel of BACKEND_CORE_IPC_INVOKE_CHANNELS) {
      ipcMain.removeHandler(channel)
    }
  }

  return {
    register(): void {
      removeHandlers()
      for (const channel of BACKEND_CORE_IPC_INVOKE_CHANNELS) {
        ipcMain.handle(channel, (event, ...args: unknown[]) => forwardInvoke(channel, event, args))
      }
    },
    dispose(): void {
      for (const controller of activeControllers) {
        controller.abort()
      }
      activeControllers.clear()
      removeHandlers()
    }
  }
}
