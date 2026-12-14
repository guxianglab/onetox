import type { Page } from '@stablyai/playwright-test'
import { test } from '../desktop/electron-fixtures/orca-app'
import { expect } from '@stablyai/playwright-test'
import {
  configureGoldenStubAgent,
  getGoldenStubAgentLaunchEnv,
  GOLDEN_STUB_READY_MARKER,
  launchGoldenStubAgentFromNewTab
} from './golden-stub-agent'
import {
  ensureTerminalVisible,
  waitForActiveWorktree,
  waitForSessionReady
} from '../desktop/renderer-probes/store'
import '../terminal/input/terminal'
import { getTerminalContent } from '../terminal/layout/terminal-pane-identity'
import type { BuiltInWindowsTerminalShell } from '../../../src/shared/shell/launch/windows-terminal-shell'

// Covers the Windows-only tab-bar launch path that the default-shell test misses.

test.use({ launchEnv: getGoldenStubAgentLaunchEnv() })

const WINDOWS_SHELLS: readonly BuiltInWindowsTerminalShell[] = [
  'powershell.exe',
  'cmd.exe',
  'git-bash'
]

async function openWorkspaceTerminal(page: Page): Promise<void> {
  await waitForSessionReady(page)
  await waitForActiveWorktree(page)
  await ensureTerminalVisible(page)
}

// Suite-level skipping avoids launching Electron for each unsupported case.
test.describe('Windows runtimes', () => {
  test.skip(process.platform !== 'win32', 'Windows agent launch matrix is Windows-only')

  for (const shell of WINDOWS_SHELLS) {
    test(`tab-bar + menu launches an agent under ${shell} @tab-bar-agent-launch-golden`, async ({
      orcaPage
    }) => {
      await openWorkspaceTerminal(orcaPage)
      // Each shell family requires different launch-command quoting.
      await configureGoldenStubAgent(orcaPage, { agent: 'opencode', windowsShell: shell })
      await launchGoldenStubAgentFromNewTab(orcaPage)

      expect(await getTerminalContent(orcaPage)).toContain(GOLDEN_STUB_READY_MARKER)
    })
  }
})
