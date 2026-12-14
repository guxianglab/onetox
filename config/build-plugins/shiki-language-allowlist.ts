import { dirname, resolve } from 'node:path'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import type { Plugin } from 'vite'

const VIRTUAL_SHIKI_LANGS_ID = 'virtual:orca-shiki-langs-allowlist'
const RESOLVED_VIRTUAL_SHIKI_LANGS_ID = `\0${VIRTUAL_SHIKI_LANGS_ID}`

export const SHIKI_ALLOWED_LANGUAGE_IDS = [
  'typescript',
  'javascript',
  'tsx',
  'jsx',
  'python',
  'go',
  'java',
  'rust',
  'c',
  'cpp',
  'csharp',
  'sql',
  'shellscript',
  'powershell',
  'bat',
  'yaml',
  'json',
  'jsonc',
  'toml',
  'ini',
  'xml',
  'dotenv',
  'html',
  'css',
  'scss',
  'less',
  'markdown',
  'diff',
  'docker',
  'make',
  'kotlin',
  'php',
  'ruby',
  'vue',
  'graphql',
  'proto',
  'nginx'
] as const

type AllowedLanguageMeta = {
  id: string
  name: string
  aliases?: string[]
}

function readAllowedShikiLanguages(): AllowedLanguageMeta[] {
  const require = createRequire(import.meta.url)
  const langsEntry = require.resolve('shiki/langs')
  const entrySource = readFileSync(langsEntry, 'utf8')
  const reExportMatch = entrySource.match(/from\s+"([^"]+)"/)
  if (!reExportMatch) {
    throw new Error(`[shiki-language-allowlist] Unexpected shiki/langs entry: ${langsEntry}`)
  }
  const fullBundlePath = resolve(dirname(langsEntry), reExportMatch[1])
  const fullBundleSource = readFileSync(fullBundlePath, 'utf8')
  const arrayMatch = fullBundleSource.match(/const bundledLanguagesInfo = (\[[\s\S]*?\n\]);/)
  if (!arrayMatch) {
    throw new Error(
      `[shiki-language-allowlist] Could not locate bundledLanguagesInfo in ${fullBundlePath}`
    )
  }

  const allowed = new Set<string>(SHIKI_ALLOWED_LANGUAGE_IDS)
  const entryRegex =
    /\{\s*"id":\s*"([^"]+)",\s*"name":\s*"([^"]+)"(?:,\s*"aliases":\s*(\[[^\]]*\]))?,\s*"import":\s*\(\(\)\s*=>\s*import\("[^"]+"\)\)\s*\}/g
  const collected: AllowedLanguageMeta[] = []
  let match: RegExpExecArray | null
  while ((match = entryRegex.exec(arrayMatch[1])) !== null) {
    const id = match[1]
    if (!allowed.has(id)) {
      continue
    }
    const aliases = match[3] ? parseAliases(match[3]) : undefined
    collected.push({ id, name: match[2], ...(aliases ? { aliases } : {}) })
  }
  return collected
}

/** The bundled-language source spells aliases as a JSON string array; tolerate nothing else. */
function parseAliases(raw: string): string[] | undefined {
  const parsed: unknown = JSON.parse(raw)
  return Array.isArray(parsed) && parsed.every((alias) => typeof alias === 'string')
    ? parsed
    : undefined
}

function generateSubsetShikiLangsModule(): string {
  const entries = readAllowedShikiLanguages()
  const infoLines = entries.map((entry) => {
    const aliasesPart = entry.aliases ? `aliases: ${JSON.stringify(entry.aliases)}, ` : ''
    return `  { id: ${JSON.stringify(entry.id)}, name: ${JSON.stringify(entry.name)}, ${aliasesPart}import: () => import(${JSON.stringify(`shiki/langs/${entry.id}.mjs`)}) }`
  })
  return `// Auto-generated virtual shiki/langs subset for enterprise allowlisted grammars.
export const bundledLanguagesInfo = [
${infoLines.join(',\n')}
];
export const bundledLanguagesBase = Object.fromEntries(bundledLanguagesInfo.map((i) => [i.id, i.import]));
export const bundledLanguagesAlias = Object.fromEntries(bundledLanguagesInfo.flatMap((i) => i.aliases?.map((a) => [a, i.import]) || []));
const bundledLanguagesMap = { ...bundledLanguagesBase, ...bundledLanguagesAlias };
const isSyntheticLang = (prop) =>
  typeof prop === 'string' && prop !== '__esModule' && prop !== 'then' && prop !== 'default';
const plainFallback = (lang) => () =>
  Promise.resolve({ default: [{ name: lang, scopeName: 'text.' + lang, patterns: [], repository: {} }] });
// Why: @pierre/diffs probes hasOwnProperty + bundledLanguages[lang]; synthesize plain text for stripped langs instead of throwing.
export const bundledLanguages = new Proxy(bundledLanguagesMap, {
  get(target, prop, receiver) {
    if (Object.prototype.hasOwnProperty.call(target, prop)) {
      return Reflect.get(target, prop, receiver);
    }
    if (isSyntheticLang(prop)) {
      return plainFallback(prop);
    }
    return Reflect.get(target, prop, receiver);
  },
  has(target, prop) {
    return Object.prototype.hasOwnProperty.call(target, prop) || isSyntheticLang(prop);
  },
  getOwnPropertyDescriptor(target, prop) {
    const own = Reflect.getOwnPropertyDescriptor(target, prop);
    if (own) {
      return own;
    }
    if (isSyntheticLang(prop)) {
      return { configurable: true, enumerable: false, writable: false, value: plainFallback(prop) };
    }
    return undefined;
  }
});
`
}

/** Redirects `shiki/langs` to an allowlist subset (~37 common languages) so 200+ exotic grammars are not bundled. */
export function createShikiLanguageAllowlistPlugin(): Plugin {
  let cachedModule: string | null = null
  return {
    name: 'orca-shiki-language-allowlist',
    enforce: 'pre',
    resolveId(source) {
      if (source === 'shiki/langs') {
        return RESOLVED_VIRTUAL_SHIKI_LANGS_ID
      }
      return null
    },
    load(id) {
      if (id !== RESOLVED_VIRTUAL_SHIKI_LANGS_ID) {
        return null
      }
      cachedModule ??= generateSubsetShikiLangsModule()
      return cachedModule
    }
  }
}
