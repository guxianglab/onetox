import type { ILinkProvider, Terminal } from '@xterm/xterm'

/** Convert synchronous provideLinks errors to no-link results. Pathological wrapped lines can make web-links LinkComputer throw RangeError into window.onerror and kill the renderer; degrading one hover preserves retry on mouse movement. */
export function guardLinkProvider(provider: ILinkProvider): ILinkProvider {
  return {
    provideLinks(bufferLineNumber, callback) {
      let callbackInvoked = false
      const trackedCallback: typeof callback = (links) => {
        callbackInvoked = true
        callback(links)
      }
      try {
        provider.provideLinks(bufferLineNumber, trackedCallback)
      } catch {
        // Resolve only if the throwing provider has not delivered already; callbacks must remain single-shot.
        if (!callbackInvoked) {
          callback(undefined)
        }
      }
    }
  }
}

/** Wrap registration before any provider/addon loads, including internal web-links providers, so all pass through guardLinkProvider. */
export function installGuardedLinkProviderRegistration(terminal: Terminal): void {
  // Missing future/stub registerLinkProvider must not prevent pane creation.
  if (typeof terminal.registerLinkProvider !== 'function') {
    return
  }
  const register = terminal.registerLinkProvider.bind(terminal)
  terminal.registerLinkProvider = (provider: ILinkProvider) => {
    return register(guardLinkProvider(provider))
  }
}
