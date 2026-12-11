import { chmod, mkdir, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'
import { shouldWaitForSetupBeforeAgentStartup } from '../../shared/agent-launch/startup/setup-agent-startup-policy'
import {
  nativeWindowsPathToPosixShellPath,
  type SetupRunnerShell
} from '../../shared/agent-launch/startup/setup-runner-command'
import { scriptDeclaresPosixShell } from '../../shared/workspace-setup/setup-script-shebang'
import { resolveWindowsShellStartupFamily } from '../../shared/shell/launch/windows-terminal-shell'
import { resolveWindowsGitBashShellPath } from '../pty/shell-startup/git-bash'
import { gitExecFileAsync } from '../git/command-runner/git-exec-file'
import { withRepositoryGitCause } from '../git/repository-git-cause'
import { isLocalGitRuntimeRouterInstalled } from '../git/command-runner/host-routing/local-git-runtime-route'
import { readWorktreeGitPath } from '../git/worktrees/catalog/worktree-git-path'
import type { HookRuntimeTarget } from './hook-runtime-target'
import {
  SETUP_RUNNER_PATH_ENV_KEYS,
  getSetupRunnerEnvVars,
  type HookWorkspaceIdentity
} from './setup-hook-env-vars'
import { ignoreFolderSetupRunners, newFolderSetupRunnerPath } from './folder-setup-runner-files'
import { isFolderRepo } from '../../shared/repository/repo-kind'
import { buildPosixRunnerScript, buildWindowsRunnerScript } from './setup-runner-script-text'

import type { WorkspaceHookOwner } from '../../shared/workspace-setup/hooks/workspace-hook-owner'
import type { WorktreeSetupLaunch } from '../../shared/worktree/creation/launch-types'
import type { SetupAgentStartupPolicy } from '../../shared/workspace-setup/orca-yaml-hook-types'
import type { ProjectExecutionRuntimeResolution } from '../../shared/execution-host/project-execution-runtime'

type SetupRunnerShellSettings = Record<string, unknown> | undefined

async function getGitPath(cwd: string, relativePath: string): Promise<string> {
  const { stdout } = await withRepositoryGitCause(
    cwd,
    {},
    { family: 'setup', reason: 'setup-runner', cache: 'uncached' },
    () =>
      gitExecFileAsync(['rev-parse', '--git-path', relativePath], {
        cwd,
        // Preserve the native fallback even for a Windows-drive WSL-runtime project.
        hostGit: true,
        timeout: 15_000
      })
  )
  return stdout.trim()
}

export async function createSetupRunnerScript(
  repo: WorkspaceHookOwner,
  worktreePath: string,
  script: string,
  projectRuntime?: ProjectExecutionRuntimeResolution | HookRuntimeTarget,
  setupShell?: SetupRunnerShell,
  projectStartupPolicy?: SetupAgentStartupPolicy,
  identity?: HookWorkspaceIdentity
): Promise<WorktreeSetupLaunch> {
  return createWorktreeRunnerScript({
    identity,
    repo,
    worktreePath,
    script,
    runnerBaseName: 'setup-runner',
    waitForAgentStartup: shouldWaitForSetupBeforeAgentStartup(
      repo.hookSettings?.setupAgentStartupPolicy,
      projectStartupPolicy
    ),
    setupShell
  })
}

async function createWorktreeRunnerScript(args: {
  repo: WorkspaceHookOwner
  worktreePath: string
  script: string
  runnerBaseName: 'setup-runner'
  waitForAgentStartup?: boolean
  setupShell?: SetupRunnerShell
  identity?: HookWorkspaceIdentity
}): Promise<WorktreeSetupLaunch> {
  const {
    repo,
    worktreePath,
    script,
    runnerBaseName,
    waitForAgentStartup,
    setupShell,
    identity
  } = args
  const envVars = getSetupRunnerEnvVars(repo, worktreePath, identity)
  const nativeWindowsWorktree = process.platform === 'win32'
  // Preserve existing Windows cmd script syntax; only a shebang opts into bash, regardless of terminal preference.
  const runnerShell: SetupRunnerShell = nativeWindowsWorktree
    ? setupShell?.family === 'posix' && scriptDeclaresPosixShell(script)
      ? setupShell
      : { family: 'cmd' }
    : { family: 'posix' }
  // Report the typing shell, not the runner format: cmd /c typed through Git Bash triggers MSYS path rewriting.
  const launchShell: SetupRunnerShell | undefined = nativeWindowsWorktree
    ? (setupShell ?? { family: 'cmd' })
    : undefined
  const runnerExtension = runnerShell.family === 'cmd' ? 'cmd' : 'sh'
  const runnerScriptPath = isFolderRepo(repo)
    ? newFolderSetupRunnerPath(
        worktreePath,
        requireFolderIdentity(identity).worktreeId,
        runnerExtension
      )
    : await resolveGitRunnerScriptPath(worktreePath, runnerBaseName, runnerExtension)

  await mkdir(dirname(runnerScriptPath), { recursive: true })
  if (isFolderRepo(repo)) {
    await ignoreFolderSetupRunners(dirname(dirname(runnerScriptPath)))
  }

  if (runnerShell.family === 'cmd') {
    await writeFile(runnerScriptPath, buildWindowsRunnerScript(script), 'utf-8')
  } else {
    await writeFile(runnerScriptPath, buildPosixRunnerScript(script), 'utf-8')
    if (!nativeWindowsWorktree) {
      await chmod(runnerScriptPath, 0o755)
    }
  }

  if (nativeWindowsWorktree && runnerShell.family === 'posix') {
    // Convert only path-valued variables to the /c/... form Git Bash uses.
    for (const key of SETUP_RUNNER_PATH_ENV_KEYS) {
      const value = envVars[key]
      if (value) {
        envVars[key] = nativeWindowsPathToPosixShellPath(value)
      }
    }
  }

  return {
    runnerScriptPath,
    envVars,
    // Preserve the typing shell so launch can translate WSL paths and quote for the native terminal.
    ...(launchShell ? { shell: launchShell } : {}),
    ...(waitForAgentStartup === true ? { waitForAgentStartup: true } : {})
  }
}

function requireFolderIdentity(identity: HookWorkspaceIdentity | undefined): HookWorkspaceIdentity {
  if (!identity) {
    throw new Error('A folder workspace setup runner needs the workspace it runs for.')
  }
  return identity
}

async function resolveGitRunnerScriptPath(
  worktreePath: string,
  runnerBaseName: 'setup-runner',
  runnerExtension: 'sh' | 'cmd'
): Promise<string> {
  // Linked worktrees have .git files; resolve the per-worktree gitdir through Git.
  const gitRelPath = `orca/${runnerBaseName}.${runnerExtension}`
  // Read the link with the D1c Git router when it is installed.
  const fromLink = isLocalGitRuntimeRouterInstalled()
    ? await readWorktreeGitPath(worktreePath, gitRelPath, [])
    : null
  return fromLink ?? (await getGitPath(worktreePath, gitRelPath))
}

export function resolveSetupRunnerShell(
  settings: SetupRunnerShellSettings,
  platform: NodeJS.Platform = process.platform,
  options: { resolveGitBashShellPath?: (shell: string) => string | null } = {}
): SetupRunnerShell | undefined {
  if (platform !== 'win32') {
    return undefined
  }

  const terminalWindowsShell = settings?.terminalWindowsShell
  const configuredShell =
    typeof terminalWindowsShell === 'string' && terminalWindowsShell.trim()
      ? terminalWindowsShell.trim()
      : 'powershell.exe'
  const shellBasename = configuredShell.replaceAll('\\', '/').split('/').pop()?.toLowerCase()
  const family = resolveWindowsShellStartupFamily(configuredShell)
  if (family === 'posix' && shellBasename !== 'wsl.exe' && shellBasename !== 'wsl') {
    // Match PTY Git Bash resolution; other bash flavors do not use the runner's MSYS /c/... paths.
    const resolveGitBashShellPath =
      options.resolveGitBashShellPath ??
      ((shell: string) => resolveWindowsGitBashShellPath(shell, { platform }))
    if (resolveGitBashShellPath(configuredShell)) {
      // A POSIX terminal can launch bash; each script's shebang still decides its runner format.
      return { family: 'posix' }
    }
  }

  // PowerShell and WSL-as-terminal can invoke existing Windows cmd scripts without changing their syntax.
  return { family: 'cmd' }
}
