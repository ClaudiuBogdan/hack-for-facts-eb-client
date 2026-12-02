/**
 * The G1 sampler: renders a sample of a child sitemap's pages in Chromium, as a crawler that runs JavaScript sees them.
 *
 * personal-data's condition G1 (1 Dec 2026): before a type is released (`SITEMAP_DETAIL_TYPES`), its pages are read
 * from the DOM after hydration, not only from the server HTML. Each sampled page's title, meta description, robots
 * meta, canonical, JSON-LD and visible text go to personal-data, with the flags of `src/server/sitemap/sample-flags.ts`,
 * for that type's GO or HOLD.
 *
 * Arguments:
 * - `--sitemap`: the index or one child file. With a local build: the build's own `/sitemap.xml`, with the type
 *   released and `INTERNAL_API_URL` pointed at the API that holds the lists.
 * - `--origin`: renders each listed address on another origin, e.g. a local build.
 * - `--types`: keeps the named types only.
 * - `--per-file`: how many pages per child file, spread evenly over its list (default 30).
 * - `--out`: where to write the dump (default ./sitemap-samples).
 *
 * Output:
 * - `<out>/sitemap-<type>-<part>.jsonl`: one record per page.
 * - `<out>/summary.tsv`.
 * - A console summary per type.
 * - Exit 1 when a page is not a 200, carries noindex, or shows a valid CNP.
 *
 * Pages load one at a time, a second apart. Read-only.
 *
 *   node --import tsx scripts/sample-sitemap-pages.ts --sitemap http://127.0.0.1:3311/sitemap.xml --origin https://transparenta.eu --per-file 30
 */

import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { parseArgs } from 'node:util'
import { chromium, type Page } from 'playwright'
import { flagsOf, sampleIndices } from '../src/server/sitemap/sample-flags'

const { values } = parseArgs({
  options: {
    sitemap: { type: 'string' },
    origin: { type: 'string' },
    types: { type: 'string' },
    'per-file': { type: 'string', default: '30' },
    out: { type: 'string', default: 'sitemap-samples' },
  },
})
if (!values.sitemap) throw new Error('--sitemap <url of /sitemap.xml or of one /sitemap-<type>-<part>.xml> is required')
const sitemapUrl = new URL(values.sitemap)
const perFile = Number(values['per-file'])
const onlyTypes = values.types ? new Set(values.types.split(',').map((type) => type.trim())) : null
const outDir = values.out as string
const CHILD = /\/sitemap-([a-z]+(?:-[a-z]+)*)-([1-9][0-9]*)\.xml$/u
const TEXT_CAP = 60_000

const locsOf = (xml: string) => [...xml.matchAll(/<loc>([^<]*)<\/loc>/gu)].map(([, loc]) => loc.replace(/&amp;/gu, '&'))

async function fetchText(url: URL): Promise<string> {
  const response = await fetch(url, { headers: { 'user-agent': 'transparenta-g1-sampler' } })
  if (response.status !== 200) throw new Error(`${url.pathname}: HTTP ${response.status}`)
  return response.text()
}

/** Each child sitemap to sample, with its type, read from the sitemap's own origin. */
async function childFiles(): Promise<ReadonlyArray<{ readonly type: string; readonly url: URL }>> {
  const xml = await fetchText(sitemapUrl)
  const locs = xml.includes('<sitemapindex') ? locsOf(xml) : [sitemapUrl.href]
  return locs.flatMap((loc) => {
    const url = new URL(new URL(loc).pathname, sitemapUrl.origin)
    const type = CHILD.exec(url.pathname)?.[1]
    return type && type !== 'sections' && (!onlyTypes || onlyTypes.has(type)) ? [{ type, url }] : []
  })
}

/** As the integration tests wait (tests/utils/test-helpers.ts): the network idle, the skeletons gone, React owning the body. */
async function waitForHydration(page: Page): Promise<boolean> {
  await page.waitForLoadState('networkidle', { timeout: 15_000 }).catch(() => undefined)
  await page
    .locator('.animate-pulse, [class*="skeleton"]')
    .first()
    .waitFor({ state: 'hidden', timeout: 10_000 })
    .catch(() => undefined)
  const hydrated = await page
    .waitForFunction(() => Object.keys(document.body).some((key) => key.startsWith('__reactProps$')), undefined, { timeout: 15_000 })
    .then(() => true)
    .catch(() => false)
  await page.evaluate(() => new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(resolve, 0)))))
  return hydrated
}

async function renderPage(page: Page, url: string) {
  let status = 0
  for (let attempt = 1; attempt <= 2; attempt += 1) {
    try {
      const response = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 45_000 })
      status = response?.status() ?? 0
      break
    } catch (error) {
      // Zeus aborts page loads in bursts (ERR_NETWORK_CHANGED): one retry.
      if (attempt === 2) return { url, status: 0, error: error instanceof Error ? error.name : 'Error' }
      await sleep(3_000)
    }
  }
  const hydrated = await waitForHydration(page)
  const read = await page.evaluate(() => ({
    title: document.title,
    description: document.querySelector('meta[name="description"]')?.getAttribute('content') ?? null,
    robots: document.querySelector('meta[name="robots"]')?.getAttribute('content') ?? null,
    canonical: document.querySelector('link[rel="canonical"]')?.getAttribute('href') ?? null,
    jsonLd: [...document.querySelectorAll('script[type="application/ld+json"]')].map((script) => script.textContent ?? ''),
    text: document.body.innerText,
  }))
  const text = read.text.slice(0, TEXT_CAP)
  const flags = flagsOf([read.title, read.description ?? '', ...read.jsonLd, read.text].join('\n'))
  return { url, status, hydrated, ...read, text, textTruncated: read.text.length > TEXT_CAP, flags }
}

const files = await childFiles()
if (files.length === 0) throw new Error('no child sitemap to sample: release a type, or name one child file')
mkdirSync(outDir, { recursive: true })
const browser = await chromium.launch()
const context = await browser.newContext({ locale: 'ro-RO', userAgent: 'Mozilla/5.0 (X11; Linux x86_64) Chrome/150.0 Safari/537.36 transparenta-g1-sampler' })
const page = await context.newPage()
const summary = ['type\turl\tstatus\thydrated\tnoindex\tvalid_cnp\tcnp_like\tlong_digit_runs\tperson_forms\tcandidate_words']
let failed = false
try {
  for (const { type, url } of files) {
    const locs = locsOf(await fetchText(url))
    const picked = sampleIndices(locs.length, perFile).map((index) => locs[index])
    const records: Array<Awaited<ReturnType<typeof renderPage>>> = []
    for (const loc of picked) {
      const target = values.origin ? new URL(new URL(loc).pathname, values.origin).href : loc
      const record = await renderPage(page, target)
      records.push(record)
      const flags = 'flags' in record ? record.flags : null
      const noindex = 'robots' in record && /noindex/iu.test(record.robots ?? '')
      if (record.status !== 200 || noindex || (flags?.validCnp ?? 0) > 0) failed = true
      summary.push(
        [
          type,
          target,
          record.status,
          'hydrated' in record ? record.hydrated : false,
          noindex,
          flags?.validCnp ?? '',
          flags?.cnpLike ?? '',
          flags?.longDigitRuns ?? '',
          flags?.personForms.join('|') ?? '',
          flags?.candidateWords ?? '',
        ].join('\t'),
      )
      await sleep(1_000)
    }
    writeFileSync(join(outDir, url.pathname.slice(1).replace(/\.xml$/u, '.jsonl')), records.map((record) => JSON.stringify(record)).join('\n') + '\n')
    const flagged = (pick: (record: (typeof records)[number]) => boolean) => records.filter(pick).length
    console.log(
      `${type} ${url.pathname}: ${records.length} of ${locs.length} pages;`,
      `not 200: ${flagged((record) => record.status !== 200)},`,
      `not hydrated: ${flagged((record) => !('hydrated' in record) || !record.hydrated)},`,
      `noindex: ${flagged((record) => 'robots' in record && /noindex/iu.test(record.robots ?? ''))},`,
      `valid CNP: ${flagged((record) => 'flags' in record && record.flags.validCnp > 0)},`,
      `11+ digit runs: ${flagged((record) => 'flags' in record && record.flags.longDigitRuns > 0)},`,
      `person-form marks: ${flagged((record) => 'flags' in record && record.flags.personForms.length > 0)},`,
      `"candidat…": ${flagged((record) => 'flags' in record && record.flags.candidateWords > 0)}`,
    )
  }
} finally {
  await browser.close()
}
writeFileSync(join(outDir, 'summary.tsv'), summary.join('\n') + '\n')
console.log(`dump: ${outDir}/sitemap-<type>-<part>.jsonl and ${outDir}/summary.tsv`)
process.exitCode = failed ? 1 : 0
