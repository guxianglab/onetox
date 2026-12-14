#!/usr/bin/env node
// Enterprise hard-slim build: every WSL guest entry was physically stripped, so this build only
// clears the stale extraResources root and reports done. bundleWhenPresent callers upstream skip
// absent sources; restore the entries with their sources to rebuild the relays.
import { mkdirSync, rmSync } from 'node:fs'
import { join } from 'node:path'

const __dirname = import.meta.dirname
const ROOT = join(__dirname, '../../..', '..')
// Why: lets a contract test build into a temp tree instead of clobbering a developer's out/relay.
const OUT_ROOT = process.env.ORCA_WSL_GUEST_OUT_ROOT ?? join(ROOT, 'out', 'relay')
const outDir = join(OUT_ROOT, 'wsl')
// Why: the WSL relay's per-platform directories are gone; a stale one must not ship.
rmSync(OUT_ROOT, { recursive: true, force: true })
mkdirSync(outDir, { recursive: true })

console.log('WSL guest build complete (no WSL guest entries in this build).')
