import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { createStudyReader, digest, studyOrigins, selectStudyDocument, studyDocuments } from './study-pages'
import { captureStudyPage } from './study-template'
import { serializeForInlineScript } from '../lib/inline-script-json'

const fixture = { slug: 'example', edition: 'v2', languages: ['ro', 'en'], status: 'published' } as const
const pages = studyDocuments([fixture])
const url = 'https://transparenta.eu/studii/example'

describe('Pre-rendered study delivery', () => {
  it('excludes drafts, separates editions and languages and never snapshots Play', () => {
    expect(studyDocuments([{ ...fixture, status: 'draft' }])).toEqual([])
    expect(pages).toHaveLength(8)
    expect(selectStudyDocument(new Request(url + '/demografie'), pages)).toBeUndefined()
    const withAnalysis = studyDocuments([{ ...fixture, demography: true }])
    expect(selectStudyDocument(new Request(url + '/demografie'), withAnalysis)?.key).toContain('v2/ro/demografie')
    expect(new Set(pages.map(page => page.key)).size).toBe(8)
    expect(selectStudyDocument(new Request(url), pages)?.key).toContain('v2/ro/article')
    expect(selectStudyDocument(new Request(url + '/sinteza?lang=en'), pages)?.key).toContain('v2/en/sinteza')
    expect(selectStudyDocument(new Request(url + '/play'), pages)).toBeUndefined()
  })
  it('keeps preferences, identity, variants and other hosts on normal SSR', () => {
    for (const request of [
      new Request(url.replace('https:', 'http:')),
      new Request(url, { headers: { 'x-forwarded-proto': 'https, http' } }),
      new Request(url + '?lang=fr'), new Request(url + '?utm_source=test'),
      new Request(url.replace('transparenta.eu', 'dev.transparenta.eu')),
      new Request(url, { method: 'POST' }),
      ...['cookie', 'authorization', 'range', 'x-forwarded-host', 'x-transparenta-representation'].map(
        name => new Request(url, { headers: { [name]: 'test' } }),
      ),
      new Request(url, { headers: { accept: 'text/markdown' } }),
      new Request(url, { headers: { 'cache-control': 'no-cache' } }),
    ]) expect(selectStudyDocument(request, pages)).toBeUndefined()
  })
})

describe('Static study HTML', () => {
  const page = pages[0]
  const html = `<!DOCTYPE html><html lang="ro"><head><link rel="canonical" href="${url}"/>
    <meta http-equiv="origin-trial" content="__STUDY_TOKEN__"/>
    <script type="text/javascript">if (0 < 1) {} window.__APP_RUNTIME_CONFIG__ = {"url":"https://study.invalid"};</script>
    <script src="https://uptime.betterstack.com/widgets/announcement.js" data-id="__STUDY_WIDGET__" async=""></script>
    </head><body id="sus"><h1>Studiu</h1></body></html>`
  const headers = { 'content-type': 'text/html', 'content-signal': 'search=yes', link: '</llms.txt>' }
  const settings = { site: studyOrigins[0], bootstrap: 'window.__APP_RUNTIME_CONFIG__ = {"version":"current"};' }
  it('renders only the public settings into a complete, verified file, even behind TLS termination', async () => {
    const { template, headers: saved } = await captureStudyPage(page, new Response(html, { headers }))
    expect(template).not.toContain('study.invalid')
    const warning = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const directory = await mkdtemp(join(tmpdir(), 'study-pages-'))
    try {
      const file = join(directory, page.key + '.html')
      await mkdir(dirname(file), { recursive: true })
      await writeFile(file, template)
      const read = createStudyReader(directory, pages)
      expect(await read(new Request(url), () => settings)).toBeUndefined()
      expect(warning).toHaveBeenCalledTimes(1)
      await writeFile(join(directory, 'transparenta.eu/manifest.json'), JSON.stringify({
        [page.key]: { headers: saved, sha256: digest(template) },
      }))
      expect(await read(new Request(url), () => ({ ...settings, site: undefined }))).toBeUndefined()
      const config = vi.fn(() => settings)
      expect(await read(new Request(url, { headers: { cookie: 'ui-theme=dark' } }), config)).toBeUndefined()
      expect(config).not.toHaveBeenCalled()
      expect(await read(new Request(url), () => ({ ...settings, site: studyOrigins[1] }))).toBeUndefined()
      const request = new Request(url.replace('https:', 'http:'), { headers: { 'x-forwarded-proto': 'https' } })
      const response = await read(request, config)
      expect(response?.headers.get('cache-control')).toBe('private, no-store')
      expect(response?.headers.get('cdn-cache-control')).toBe('no-store')
      expect(response?.headers.has('cloudflare-cdn-cache-control')).toBe(false)
      expect(response?.headers.get('content-signal')).toBe('search=yes')
      const body = await response!.text()
      expect(body).toContain(settings.bootstrap)
      expect(body).not.toMatch(/STUDY_|origin-trial|betterstack/)
      const injection = '$&"></script><script>unexpected()'
      const variant = await read(new Request(url), () => ({
        ...settings, widget: injection, trial: injection, bootstrap: serializeForInlineScript({ value: injection }),
      }))
      const bound = await variant!.text()
      expect(bound).not.toContain('<script>unexpected')
      expect(bound).toContain('$&amp;&quot;&gt;')
      await writeFile(file, 'damaged')
      expect(await read(request, config)).toBeUndefined()
      expect(await read(new Request(url + '/editii'), config)).toBeUndefined()
    } finally {
      warning.mockRestore()
      await rm(directory, { recursive: true, force: true })
    }
  })
  it('fails generation for incomplete, private or unexpected documents', async () => {
    for (const response of [
      new Response(html, { headers, status: 503 }),
      new Response(html, { headers: { ...headers, 'set-cookie': 'user=1' } }),
      new Response(html, { headers: { ...headers, vary: 'Cookie' } }),
      ...['<!--$?-->', '<meta name="robots" content="noindex">', '<script nonce="abc">'].map(
        text => new Response(html.replace('</head>', text + '</head>'), { headers }),
      ),
      new Response(html.replace('lang="ro"', 'lang="en"'), { headers }),
      new Response(html.replace('window.__APP_RUNTIME_CONFIG__', 'changed'), { headers }),
      new Response(html.replace(url, url + '/play'), { headers }),
      new Response(html.replace('__STUDY_TOKEN__', 'changed'), { headers }),
    ]) await expect(captureStudyPage(page, response)).rejects.toThrow()
  })
})
