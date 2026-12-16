import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'

const PAGE_BYTES = Buffer.from(
  '<!doctype html><meta charset="utf-8"><title>OneTox</title>\n',
  'utf8'
)

function protocolInteger(name) {
  const source = readFileSync(
    join(
      import.meta.dirname,
      '../../../..',
      'src/shared/remote-runtime/protocol/protocol-version.ts'
    ),
    'utf8'
  )
  const match = source.match(new RegExp(`const ${name} = (\\d+)`))
  if (!match) {
    throw new Error(`placeholder phone page: ${name} not found in protocol-version.ts`)
  }
  return Number.parseInt(match[1], 10)
}

function desktopVersion() {
  const parsed = JSON.parse(
    readFileSync(join(import.meta.dirname, '../../../..', 'package.json'), 'utf8')
  )
  if (typeof parsed.version !== 'string' || parsed.version.length === 0) {
    throw new Error('placeholder phone page: root package.json has no version')
  }
  return parsed.version
}

/** Enterprise hard-slim build: the real phone page retired with the mobile surface, but the
 *  packaged orcad keeps its phone-page contract (template parity, materializer, worker preflight),
 *  so a schema-valid placeholder page ships instead of failing the build. */
export function stagePlaceholderMobileWebBundle(outputDir) {
  const bundleDir = join(outputDir, 'out', 'mobile-web')
  const asset = {
    path: 'index.html',
    sha256: createHash('sha256').update(PAGE_BYTES).digest('hex'),
    byteLength: PAGE_BYTES.byteLength,
    contentType: 'text/html; charset=utf-8'
  }
  const buildId = createHash('sha256')
    .update(
      JSON.stringify([
        {
          path: asset.path,
          sha256: asset.sha256,
          byteLength: asset.byteLength,
          contentType: asset.contentType
        }
      ]),
      'utf8'
    )
    .digest('hex')
  const manifest = {
    schemaVersion: 1,
    buildId,
    desktopVersion: desktopVersion(),
    minCompatibleRuntimeProtocolVersion: protocolInteger('MIN_COMPATIBLE_RUNTIME_SERVER_VERSION'),
    runtimeProtocolVersion: protocolInteger('RUNTIME_PROTOCOL_VERSION'),
    totalBytes: asset.byteLength,
    entrypoint: 'index.html',
    assets: [asset]
  }
  mkdirSync(dirname(join(bundleDir, 'manifest.json')), { recursive: true })
  writeFileSync(join(bundleDir, 'index.html'), PAGE_BYTES)
  writeFileSync(join(bundleDir, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`)
}
