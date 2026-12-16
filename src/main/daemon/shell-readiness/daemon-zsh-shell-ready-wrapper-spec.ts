import type { ZshStartupHookSpec } from '../../pty/shell-startup/zsh-startup-wrapper-builder'
import { SHELL_READY_MARKER } from './daemon-shell-ready-marker'

export function getDaemonZshWrapperSpec(): ZshStartupHookSpec {
  return {
    headerLabel: 'OneTox daemon zsh shell-ready wrapper',
    readyMarkerEscaped: SHELL_READY_MARKER,
    osc133CommandMarkers: true,
    startupCommandDelivery: false,
    overlayRestoreComment:
      "# Why: ~/.zshrc can export the user's default OpenCode config after spawn.",
    restores: {
      agentTeamsPath: true,
      remoteCliBinDir: false,
      codexHome: true
    }
  }
}
