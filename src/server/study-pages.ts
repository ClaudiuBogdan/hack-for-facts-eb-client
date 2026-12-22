import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { basename, dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import policy from '../../config/cloudflare-public-html.json'
import { STUDY_INDEX, STUDY_PREVIEW_ORIGINS, type StudyIndexEntry } from '../features/studies/registry/study-index'

export const studyOrigins = [
  'https://' + policy.productionHomepage.hostname,
  ...STUDY_PREVIEW_ORIGINS,
] as const

// The same image is promoted between sites. Only registry literals can name
// an artifact. Play, the catalogue and request-specific views stay on SSR.
export function studyDocuments(entries: readonly StudyIndexEntry[], origin: string = studyOrigins[0]) {
  return entries.filter(entry => entry.status === 'published' || (entry.status === 'preview' && STUDY_PREVIEW_ORIGINS.includes(origin)))
    .flatMap(({ slug, edition, languages, demography, status }) => {
    if (![slug, edition].every(value => /^[a-z0-9-]+$/i.test(value))) throw new Error('Invalid study path')
    return languages.flatMap(lang => ['', '/sinteza', '/metodologie', ...(demography ? ['/demografie'] : []), '/editii'].map(suffix => ({
      slug, lang, suffix, preview: status === 'preview',
      url: `${origin}/studii/${slug}${suffix}${lang === 'ro' ? '' : '?lang=' + lang}`,
      key: `${new URL(origin).hostname}/${slug}/${edition}/${lang}/${suffix.slice(1) || 'article'}`,
    })))
  })
}

export type StudyPage = ReturnType<typeof studyDocuments>[number]
export type StudyManifest = Record<string, { sha256: string; headers: Record<string, string> }>
const documents = studyOrigins.flatMap(origin => studyDocuments(STUDY_INDEX, origin))

export function selectStudyDocument(request: Request, pages = documents) {
  if (!pages.length || request.method !== 'GET') return
  // Nitro sees HTTP after TLS termination. Match the HTTPS public URL only
  // for the original host and an unambiguous HTTPS protocol, never a forwarded host.
  const protocol = request.headers.get('x-forwarded-proto')
  if (protocol !== null && protocol !== 'https') return
  const url = protocol === 'https' ? request.url.replace(/^http:/, 'https:') : request.url
  const page = pages.find(p => p.url === url)
  if (!page) return
  const { headers } = request
  const accept = headers.get('accept')?.toLowerCase() ?? '*/*'
  if (accept !== '*/*' && (!accept.startsWith('text/html') || accept.includes('text/markdown'))) return
  if (/no-cache|no-store/i.test(headers.get('cache-control') ?? '')) return
  if (['cookie', ...policy.bypassHeaders, ...policy.productionHomepage.defaultCacheKeyHeaders].some(name => headers.has(name))) return
  return page
}

// The shell's only environment-specific markup besides the canonical site.
// The build records these slots in the head, never in the editorial text.
export const slots = {
  bootstrap: '/*STUDY_PUBLIC_BOOTSTRAP*/',
  trial: '<!--STUDY_ORIGIN_TRIAL-->',
  widget: '<!--STUDY_STATUS_WIDGET-->',
}

export function digest(data: Uint8Array | string) {
  return createHash('sha256').update(data).digest('hex')
}

export interface StudySettings {
  environment?: string
  site: string | undefined
  bootstrap: string
  trial?: string
  widget?: string
}

function attribute(value: string) {
  return value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

export function bindSettings(html: string, settings: StudySettings) {
  // Replace only the original markers in one pass. A config value containing
  // a dollar sign or another marker must always remain literal data.
  return html.replace(/\/\*STUDY_PUBLIC_BOOTSTRAP\*\/|<!--STUDY_(?:ORIGIN_TRIAL|STATUS_WIDGET)-->/g, slot => {
    if (slot === slots.bootstrap) return settings.bootstrap
    if (slot === slots.trial) return settings.trial ? `<meta http-equiv="origin-trial" content="${attribute(settings.trial)}"/>` : ''
    return settings.widget ? `<script src="https://uptime.betterstack.com/widgets/announcement.js" data-id="${attribute(settings.widget)}" async=""></script>` : ''
  })
}

// Resolve from the packaged module, even when Nitro nests it in a chunk or
// the process runs from another working directory.
function studyDirectory() {
  let directory = dirname(fileURLToPath(import.meta.url))
  while (basename(directory) !== 'server' && directory !== dirname(directory)) directory = dirname(directory)
  return join(directory, 'study-pages')
}

export function createStudyReader(directory = studyDirectory(), pages: StudyPage[] = documents) {
  const indexes = new Map<string, Promise<StudyManifest>>()
  const warned = new Set<string>()
  return async (request: Request, settings: () => StudySettings) => {
    const page = selectStudyDocument(request, pages)
    if (!page) return
    const config = settings()
    if (page.preview && config.environment !== 'development') return
    const target = new URL(page.url)
    if (target.origin !== config.site?.replace(/\/$/, '')) return
    try {
      // Only the small index is retained. The OS can reclaim file cache under pressure.
      let manifest = indexes.get(target.hostname)
      if (!manifest) {
        manifest = readFile(join(directory, target.hostname, 'manifest.json'), 'utf8').then(json => JSON.parse(json) as StudyManifest)
        indexes.set(target.hostname, manifest)
        void manifest.catch(() => indexes.delete(target.hostname))
      }
      const entry = (await manifest)[page.key]
      if (!entry) throw new Error('Unlisted artifact')
      const bytes = await readFile(join(directory, page.key + '.html'))
      if (digest(bytes) !== entry.sha256) throw new Error('Invalid artifact checksum')
      return new Response(bindSettings(bytes.toString('utf8'), config), { headers: {
        ...entry.headers, 'cache-control': 'private, no-store', 'cdn-cache-control': 'no-store',
      } })
    } catch {
      // A transient failure must not disable later reads or flood the logs.
      if (!warned.has(page.key)) {
        warned.add(page.key)
        console.warn('Static study unavailable, rendering on request', page.key)
      }
      return undefined
    }
  }
}
