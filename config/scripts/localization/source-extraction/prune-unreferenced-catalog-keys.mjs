#!/usr/bin/env node
// Prunes catalog keys that no source references — the repair for verify-localization-extraction's
// "keys no source references" finding, which the enterprise trim left behind when it retired the
// features those keys render. Run `pnpm sync:localization-runtime-catalog` afterwards.
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import process from 'node:process'
import { pathToFileURL } from 'node:url'

import {
  collectSourceKeyEvidence,
  compareExtraction,
  findUnreferencedKeys
} from './verify-localization-extraction.mjs'

const EN_CATALOG_PATH = path.join('src', 'renderer', 'src', 'i18n', 'locales', 'en.json')
const ZH_CATALOG_PATH = path.join('src', 'renderer', 'src', 'i18n', 'locales', 'zh.json')

// The same check-extraction dance verify-localization-extraction performs: i18next-cli computes
// the catalog the current source actually references, into a throwaway directory.
async function extractToTemporaryCatalog(root, tempDir) {
  const cliPath = path.join(root, 'node_modules', 'i18next-cli', 'dist', 'esm', 'cli.js')
  const outputPattern = path.join(tempDir, '{{language}}.json')
  const [{ runProcessSync }, { describeProcessFailure }, { resolvePinnedBunExecutable }] =
    await Promise.all([
      import('@orca/process-host'),
      import('../../tool-invocation/process-failure-message.mjs'),
      import('../../tool-invocation/pinned-bun-executable.mjs')
    ])
  const program = resolvePinnedBunExecutable(root, runProcessSync) ?? process.execPath
  const result = runProcessSync({
    program,
    args: [cliPath, '--config', 'config/i18next.config.ts', 'extract', '--sync-primary', '--quiet'],
    cwd: root,
    env: {
      ...process.env,
      ORCA_I18N_EXTRACTION_OUTPUT: outputPattern.split(path.sep).join('/')
    },
    timeoutMs: null,
    maxOutputBytes: 1024 * 1024
  })
  if (result.code !== 0 || result.signal || result.timedOut || result.outputTruncated) {
    throw new Error(`Localization extraction failed: ${describeProcessFailure(result)}`)
  }
  return JSON.parse(await fs.readFile(path.join(tempDir, 'en.json'), 'utf8'))
}

/** Deletes every dotted key in `keys` from the nested catalog; returns how many were removed. */
function deleteKeys(value, keys, prefix = '') {
  let removed = 0
  for (const key of Object.keys(value)) {
    const dotted = prefix ? `${prefix}.${key}` : key
    const child = value[key]
    if (child !== null && typeof child === 'object' && !Array.isArray(child)) {
      removed += deleteKeys(child, keys, dotted)
      // A branch emptied by the prune holds no key the extraction could reference either.
      if (Object.keys(child).length === 0) {
        delete value[key]
      }
    } else if (keys.has(dotted)) {
      delete value[key]
      removed++
    }
  }
  return removed
}

/** Reads the leaf value at a dotted path; undefined when any segment is missing. */
function extractedValue(catalog, dotted) {
  let node = catalog
  for (const part of dotted.split('.')) {
    if (node === null || typeof node !== 'object' || Array.isArray(node)) {
      return undefined
    }
    node = node[part]
  }
  return typeof node === 'string' ? node : undefined
}

async function main(root = process.cwd()) {
  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'orca-i18next-prune-'))
  try {
    const [extractedCatalog, englishCatalog, keyEvidence] = await Promise.all([
      extractToTemporaryCatalog(root, tempDir),
      fs.readFile(path.join(root, EN_CATALOG_PATH), 'utf8').then(JSON.parse),
      collectSourceKeyEvidence(root)
    ])
    const result = compareExtraction(extractedCatalog, englishCatalog)
    const unreferenced = findUnreferencedKeys(result.orphans, result.extracted, keyEvidence)
    const keys = new Set(unreferenced)
    console.log(`Pruning ${keys.size} unreferenced keys`)
    const en = JSON.parse(await fs.readFile(path.join(root, EN_CATALOG_PATH), 'utf8'))
    const zh = JSON.parse(await fs.readFile(path.join(root, ZH_CATALOG_PATH), 'utf8'))
    for (const catalog of [en, zh]) {
      const removed = deleteKeys(catalog, keys)
      console.log(`removed ${removed} keys`)
    }
    // The extraction is the authority for what every key renders: add keys the source uses but
    // the catalogs lack, and reset drifted values (the trim edited source copy in place). zh
    // receives the English copy because no translation exists for the replacement text.
    let added = 0
    let reset = 0
    const setValue = (catalog, dotted, value) => {
      const parts = dotted.split('.')
      let node = catalog
      for (const part of parts.slice(0, -1)) {
        const next = node[part]
        node =
          next === null || typeof next !== 'object' || Array.isArray(next)
            ? (node[part] = {})
            : next
      }
      node[parts.at(-1)] = value
    }
    for (const dotted of result.missingFromEnglish) {
      const value = extractedValue(extractedCatalog, dotted)
      if (value === undefined) {
        continue
      }
      setValue(en, dotted, value)
      setValue(zh, dotted, value)
      added++
    }
    for (const key of result.fallbackDrift) {
      const value = extractedValue(extractedCatalog, key)
      if (value === undefined) {
        continue
      }
      setValue(en, key, value)
      setValue(zh, key, value)
      reset++
    }
    await fs.writeFile(path.join(root, EN_CATALOG_PATH), `${JSON.stringify(en, null, 2)}\n`)
    await fs.writeFile(path.join(root, ZH_CATALOG_PATH), `${JSON.stringify(zh, null, 2)}\n`)
    console.log(`added ${added} missing keys, reset ${reset} drifted values`)
  } finally {
    await fs.rm(tempDir, { recursive: true, force: true })
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exit(await main())
}
