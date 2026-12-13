import { toast } from 'sonner'
import { translate } from '@/i18n/i18n'
import { showBrowserOpenFailure } from '@/lib/browser/workspace/workspace-browser-open-failure-toast'
import { openSystemHttpLinkReportingOutcome } from '@/lib/browser/navigation/http-link-routing'
import type { PortForwardEntry } from '../../../../shared/remote-runtime/ssh/ssh-types'
import type { ForwardedUrlOpenRequest } from '../../../../shared/workspace/ports/forwarded-url-open'

/** Opens `url`, which names `forward`'s local port, in the system browser; returns the URL opened. */
export async function openForwardedUrlInSystemBrowser(
  url: string,
  forward: PortForwardEntry,
  forwardKind: ForwardedUrlOpenRequest['forwardKind']
): Promise<string | null> {
  const open = window.api.shell.openForwardedUrl
  try {
    if (!open) {
      return (await openSystemHttpLinkReportingOutcome(url)) ? url : null
    }
    const result = await open({
      url,
      forwardKind,
      connectionId: forward.connectionId,
      forwardId: forward.id,
      localPort: forward.localPort,
      remoteHost: forward.remoteHost,
      remotePort: forward.remotePort
    })
    if (!result.opened) {
      showBrowserOpenFailure(null)
      return null
    }
    if (result.movedToIpv4) {
      toast.info(
        translate(
          'auto.lib.workspace.ports.forwardedUrl.openedIpv4',
          'Opened 127.0.0.1:{{port}} instead of localhost',
          { port: forward.localPort }
        ),
        {
          description: translate(
            'auto.lib.workspace.ports.forwardedUrl.openedIpv4Reason',
            'Another app on this computer uses localhost:{{port}}.',
            { port: forward.localPort }
          )
        }
      )
    }
    return result.url
  } catch {
    showBrowserOpenFailure(null)
    return null
  }
}
