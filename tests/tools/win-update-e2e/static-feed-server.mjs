// Minimal static HTTP server for the intranet update feed: exactly what a real deployment
// serves the app — plain GETs of latest.yml / installer / blockmap from a directory, with a
// JSONL request log the harness asserts against. Single-range support only (the updater's
// differential downloader falls back to a full download when ranges/multi-range fail), so the
// proof never depends on differential behavior.
import { createServer } from 'node:http'
import { createReadStream, existsSync, statSync, appendFileSync } from 'node:fs'
import { join, extname } from 'node:path'

const CONTENT_TYPES = {
  '.yml': 'text/yaml',
  '.exe': 'application/octet-stream',
  '.blockmap': 'application/gzip'
}

export function startStaticFeedServer(rootDir, { logPath, host = '127.0.0.1', port = 0 } = {}) {
  const resolvedRoot = rootDir.replace(/[\\/]+$/, '')
  const requests = []
  const server = createServer((req, res) => {
    const entry = { at: new Date().toISOString(), method: req.method ?? '', path: req.url ?? '' }
    requests.push(entry)
    try {
      appendFileSync(logPath, `${JSON.stringify(entry)}\n`)
    } catch {
      /* the log is evidence, not control flow */
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405).end()
      return
    }
    const relative = decodeURIComponent((req.url ?? '/').split('?')[0]).replace(/^\/+/, '')
    const file = join(resolvedRoot, relative)
    // Directory-scoped only: the feed serves its own files, nothing outside it.
    if (
      !file.toLowerCase().startsWith(resolvedRoot.toLowerCase()) ||
      !existsSync(file) ||
      !statSync(file).isFile()
    ) {
      res.writeHead(404).end('not found')
      return
    }
    const size = statSync(file).size
    const range = parseRange(req.headers.range, size)
    const headers = {
      'content-type': CONTENT_TYPES[extname(file).toLowerCase()] ?? 'application/octet-stream',
      'accept-ranges': 'bytes'
    }
    if (range) {
      headers['content-range'] = `bytes ${range.start}-${range.end}/${size}`
      headers['content-length'] = range.end - range.start + 1
      res.writeHead(206, headers)
    } else {
      headers['content-length'] = size
      res.writeHead(200, headers)
    }
    if (req.method === 'HEAD') {
      res.end()
      return
    }
    if (range) {
      createReadStream(file, { start: range.start, end: range.end }).pipe(res)
    } else {
      createReadStream(file).pipe(res)
    }
  })
  return new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(port, host, () => {
      const address = server.address()
      resolve({
        port: address.port,
        url: `http://${host}:${address.port}`,
        requests,
        close: () =>
          new Promise((done) => {
            server.close(() => done())
          })
      })
    })
  })
}

function parseRange(header, size) {
  if (!header || size === 0) {
    return null
  }
  const match = /^bytes=(\d+)-(\d*)$/.exec(header.trim())
  if (!match) {
    return null
  }
  const start = Number(match[1])
  const end = match[2] === '' ? size - 1 : Math.min(Number(match[2]), size - 1)
  if (!Number.isInteger(start) || start > end || start >= size) {
    return null
  }
  return { start, end }
}
