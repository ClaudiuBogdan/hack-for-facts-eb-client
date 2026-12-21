// Exercise the packaged Nitro entry, including TLS termination. A successful
// SSR fallback is still a failure here: it would hide a broken static reader.
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { existsSync } from 'node:fs'
import { readFile, readdir } from 'node:fs/promises'
import { request } from 'node:http'
import { createServer } from 'node:net'
import { join } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { STUDY_INDEX } from '../src/features/studies/registry/study-index'
import { digest, slots, studyDocuments, studyOrigins, type StudyManifest } from '../src/server/study-pages'

const root = '.output/server/study-pages'
const loopback = '127.0.0.1'

async function verify(origin: string) {
  const host = new URL(origin).hostname
  const pages = studyDocuments(STUDY_INDEX, origin)
  const manifest: StudyManifest = JSON.parse(await readFile(join(root, host, 'manifest.json'), 'utf8'))
  assert.deepEqual(Object.keys(manifest).sort(), pages.map(page => page.key).sort())
  const probe = createServer().listen(0, loopback)
  await once(probe, 'listening')
  const address = probe.address()
  assert(address && typeof address !== 'string')
  const { port } = address
  await new Promise<void>(resolve => probe.close(() => resolve()))

  const prod = origin === studyOrigins[0]
  const server = spawn(process.execPath, ['.output/server/index.mjs'], {
    env: {
      NODE_ENV: 'production', NITRO_HOST: loopback, NITRO_PORT: String(port), VITE_SITE_URL: origin,
      VITE_APP_NAME: 'Transparenta', VITE_APP_ENVIRONMENT: prod ? 'production' : 'development',
      VITE_APP_VERSION: 'serve-test', VITE_API_URL: 'https://public-api.invalid',
      ...(prod && { VITE_BETTER_STACK_STATUS_WIDGET_ID: 'status-test', VITE_WEBMCP_ORIGIN_TRIAL_TOKEN: 'trial-test' }),
    },
    stdio: ['ignore', 'ignore', 'inherit'],
  })
  try {
    for (let attempt = 0; ; attempt++) {
      if (attempt === 100 || server.exitCode !== null) throw new Error('Nitro did not start')
      try {
        const ready = await fetch(`http://${loopback}:${port}/robots.txt`, { signal: AbortSignal.timeout(2000) })
        await ready.body?.cancel()
        break
      } catch {
        await sleep(100)
      }
    }
    for (const entry of STUDY_INDEX) {
      if (entry.status !== 'preview') continue
      for (const path of ['', '/metodologie', '/demografie', '/sinteza', '/editii', '/play']) {
        const base = `http://${loopback}:${port}/studii/${entry.slug}${path}`
        const markdown = ['', '/metodologie', '/demografie'].includes(path)
        for (const suffix of markdown ? ['', '.md'] : ['']) {
          const response = await fetch(base + suffix, { redirect: 'manual' })
          assert.equal(response.status, prod ? 404 : 200, base + suffix)
          const body = await response.text()
          if (!prod) assert(!body.includes('romania-dincolo-de-granitele-administrative-2026.pdf'))
          if (!prod && suffix) {
            assert(response.headers.get('x-robots-tag')?.includes('noindex'))
            assert(response.headers.get('cache-control')?.includes('no-store'))
            assert(response.headers.get('content-type')?.startsWith('text/markdown'))
            const negotiated = await fetch(base, { headers: { accept: 'text/markdown' } })
            assert.equal(negotiated.status, 200)
            assert.equal(digest(await negotiated.text()), digest(body), base)
            assert(body.includes('TRANSPARENTA.EU') && body.includes('## [') && !body.includes('<Claim '))
          }
        }
      }
    }
    for (const page of pages) {
      const file = await readFile(join(root, page.key + '.html'), 'utf8')
      assert.equal(digest(file), manifest[page.key].sha256)
      const html = await new Promise<string>((resolve, reject) => {
        const req = request({
          host: loopback, port, path: page.url.slice(origin.length), signal: AbortSignal.timeout(10000),
          headers: { host, 'x-forwarded-proto': 'https', accept: 'text/html' },
        }, res => {
          if (res.statusCode !== 200 || res.headers['set-cookie'] || res.headers['cloudflare-cdn-cache-control'] ||
              res.headers['cache-control'] !== 'private, no-store' || res.headers['cdn-cache-control'] !== 'no-store') {
            res.resume()
            reject(new Error(`Unexpected status or cache headers on ${page.url}`))
            return
          }
          let body = ''
          res.setEncoding('utf8')
          res.on('data', chunk => { body += chunk })
          res.on('end', () => resolve(body))
          res.on('error', reject)
        })
        req.on('error', reject)
        req.end()
      })
      // Router hydration data includes the render timestamp. Compare the
      // complete body without dumping the article into CI logs on a mismatch.
      assert.equal(digest(html.slice(html.indexOf('</head>'))), digest(file.slice(file.indexOf('</head>'))), page.url)
      if (page.preview) {
        assert(!prod && html.includes('name="robots" content="noindex,follow"'))
        assert(!html.includes('rel="canonical"'))
      } else {
        assert(html.includes(`rel="canonical" href="${page.url}"`))
      }
      assert(!Object.values(slots).some(value => html.includes(value)) && !html.includes('study.invalid'))
      assert(html.includes('https://public-api.invalid') && html.includes('serve-test'))
      assert.equal(html.includes('data-id="status-test"'), prod)
      assert.equal(html.includes('content="trial-test"'), prod)
    }
  } finally {
    server.kill()
  }
}

async function main() {
  const expected = studyOrigins.flatMap(origin => studyDocuments(STUDY_INDEX, origin))
  if (!expected.length) {
    assert(!existsSync(root), 'A draft-only build must contain no static study artifacts')
    return
  }
  const files = (await readdir(root, { recursive: true, withFileTypes: true }))
    .filter(file => file.isFile()).map(file => join(file.parentPath, file.name))
  assert.deepEqual(files.sort(), [
    ...expected.map(page => join(root, page.key + '.html')),
    ...studyOrigins.map(origin => join(root, new URL(origin).hostname, 'manifest.json')),
  ].sort())
  for (const origin of studyOrigins) await verify(origin)
  console.log(`Verified ${expected.length} static study pages through Nitro.`)
}
void main().catch(error => {
  console.error(error)
  process.exitCode = 1
})
