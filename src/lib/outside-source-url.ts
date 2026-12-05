/**
 * Outside sources' addresses as the page may show them (owner, 5 Dec 2026): a link to an outside source's API or
 * webservice is not for readers, so the page names the source instead; a web page or a document keeps its link.
 *
 * The scrapper and the API store the address they read from — often an API (e-licitatie `api-pub`, INS
 * `tempo-ins/matrix`, MIPE's `projects.json`, ArcGIS `rest`, CKAN `api/3/action`, `proiecte.pnrr.gov.ro/api`). The
 * data schemas pass every such address through {@link clientSourceUrl}, so it never reaches the query cache (the
 * server-rendered HTML carries that cache), and the components check again before they draw a link.
 */

/** Our own sites: their `.json` routes and `/api/` paths are ours, not an outside source's. */
const OWN_HOST = /(^|\.)transparenta\.eu$|^localhost$|^127\.0\.0\.1$/

/** A path an outside API answers on, rather than a page or a document. */
const API_PATH = /\/(?:api-pub|tempo-ins|rest|ords|api)(?:\/|$)|\.json(?:\.gz)?$/

const ELICITATIE_PUBLIC_ORIGIN = 'https://e-licitatie.ro'

/**
 * e-licitatie `api-pub` reads that have a public `/pub/` page, as the scrapper's own referers pair them. Only these
 * two are confirmed; any other `api-pub` address is named, not linked.
 */
const ELICITATIE_API_TO_PAGE: ReadonlyArray<{ readonly pattern: RegExp; readonly page: (id: string) => string }> = [
  { pattern: /^\/api-pub\/PublicDirectAcquisition\/getView\/([^/]+)\/?$/i, page: (id) => `/pub/direct-acquisition/view/${id}` },
  { pattern: /^\/api-pub\/C_PUBLIC_CANotice\/get\/([^/]+)\/?$/i, page: (id) => `/pub/notices/ca-notices/view-c/${id}` },
]

type Parsed = { readonly url: URL; readonly host: string }

/** An absolute address, scheme-relative ones included, with its host lower-cased and without a trailing dot. */
function parse(value: string): Parsed | null {
  try {
    const url = new URL(value.startsWith('//') ? `https:${value}` : value)
    return { url, host: url.hostname.toLowerCase().replace(/\.+$/, '') }
  } catch {
    return null
  }
}

function isElicitatieHost(host: string): boolean {
  return host === 'e-licitatie.ro' || host.endsWith('.e-licitatie.ro')
}

function isApi({ url, host }: Parsed): boolean {
  if (OWN_HOST.test(host)) return false
  if (host.startsWith('api.')) return true
  let path = url.pathname.toLowerCase()
  try {
    path = decodeURIComponent(path)
  } catch {
    // A malformed escape: test the path as written.
  }
  return API_PATH.test(path)
}

/** Whether an address is an outside source's API or webservice. A relative address is ours, so never one. */
export function isOutsideDataApiUrl(value: string | null | undefined): boolean {
  const parsed = value ? parse(value.trim()) : null
  return parsed !== null && isApi(parsed)
}

/**
 * The address a reader may open for a source: an e-licitatie `api-pub` read becomes its `/pub/` page when it has one;
 * any other outside API, an empty value or a scheme other than http(s) gives null, and the page names the source
 * instead. Pages and documents come back as given.
 */
export function clientSourceUrl(value: string | null | undefined): string | null {
  const trimmed = value?.trim()
  if (!trimmed) return null
  const parsed = parse(trimmed)
  if (!parsed) return /^[a-z][a-z0-9+.-]*:/i.test(trimmed) ? null : trimmed
  if (parsed.url.protocol !== 'http:' && parsed.url.protocol !== 'https:') return null
  if (isElicitatieHost(parsed.host)) {
    for (const rule of ELICITATIE_API_TO_PAGE) {
      const id = parsed.url.pathname.match(rule.pattern)?.[1]
      if (id) return `${ELICITATIE_PUBLIC_ORIGIN}${rule.page(decodeURIComponent(id))}`
    }
  }
  return isApi(parsed) ? null : trimmed
}

/** The source's site, for the text that stands in for a link (`e-licitatie.ro`, `proiecte.pnrr.gov.ro`). */
export function outsideSourceName(value: string | null | undefined): string | null {
  const parsed = value ? parse(value.trim()) : null
  if (!parsed) return null
  return isElicitatieHost(parsed.host) ? 'e-licitatie.ro' : parsed.host.replace(/^www\./, '')
}
