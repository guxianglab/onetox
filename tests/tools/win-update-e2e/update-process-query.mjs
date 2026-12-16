// The process query behind the intranet-update settle wait and relaunch cleanup, kept in its
// own module so it can be checked on a developer machine (node update-process-query.mjs)
// instead of being syntax-discovered on a CI round.
//
// Query rules learned on the way:
// - Match by ExecutablePath/Name, never by CommandLine: this query runs through pwsh/-Command,
//   whose own command line contains the literals it filters on, so a CommandLine match finds
//   the query process every poll (run 49419120278) and never settles. $PID is excluded too.
// - The NSIS installer relaunches the updated app with `--updated` (OneTox.exe --updated) when it
//   finishes; that app is NOT an installer — it is the completion signal, and it must be closed
//   (real profile, single-instance lock) before the harness launches its own isolated instance.
// - Parentheses: -and ( ... ) wraps the three conditions and must be closed before }) (run
//   49419120278 shipped a missing one and every poll failed as a PowerShell syntax error).

export function buildUpdateProcessQuery() {
  return [
    '$procs = @(Get-CimInstance Win32_Process -ErrorAction SilentlyContinue | Where-Object {',
    '  $_.ProcessId -ne $PID -and (',
    "    ($_.Name -like 'OneTox-windows-setup*') -or",
    "    ($_.Name -like 'orca-windows-setup*') -or",
    "    ($_.ExecutablePath -like '*onetox-updater*') -or",
    "    ($_.Name -eq 'OneTox.exe' -and $_.CommandLine -like '*--updated*')",
    '  )',
    '})',
    '$out = @($procs | ForEach-Object { [pscustomobject]@{ pid = $_.ProcessId; name = $_.Name; commandLine = $_.CommandLine } })',
    'ConvertTo-Json -InputObject @{ processes = $out } -Depth 3 -Compress'
  ].join('\n')
}

function asArray(value) {
  if (Array.isArray(value)) {
    return value
  }
  return value ? [value] : []
}

export function parseUpdateProcesses(stdout) {
  const trimmed = stdout.trim()
  const parsed = trimmed ? JSON.parse(trimmed) : { processes: [] }
  const processes = asArray(parsed?.processes ?? [])
  const installerBusy = processes.some((proc) => {
    const name = String(proc?.name ?? '').toLowerCase()
    return (
      name.startsWith('onetox-windows-setup') ||
      name.startsWith('orca-windows-setup') ||
      String(proc?.commandLine ?? '').includes('onetox-updater')
    )
  })
  const updatedAppPids = processes
    .filter((proc) => String(proc?.name ?? '').toLowerCase() === 'onetox.exe')
    .map((proc) => Number(proc?.pid))
    .filter((pid) => Number.isInteger(pid) && pid > 0)
  return { installerBusy, updatedAppPids, processes }
}

// Direct invocation: run the query once through the same runner the harness uses and print the
// split. On a machine with no installer running, installerBusy=false with an empty list is the
// correct answer and proves the script parses and returns.
import { resolve } from 'node:path'
if (process.argv[1] && resolve(process.argv[1]) === import.meta.filename) {
  const { runCommandSync } = await import('./powershell-runner.mjs')
  try {
    const { stdout, stderr, code } = runCommandSync(buildUpdateProcessQuery())
    if (code !== 0) {
      throw new Error(`query exited ${code}: ${stderr || stdout}`)
    }
    console.log(JSON.stringify(parseUpdateProcesses(stdout), null, 2))
  } catch (error) {
    console.error(`update-process-query FAIL: ${error?.message ?? error}`)
    process.exit(1)
  }
}
