/**
 * Every outside API shape the owner's rule (5 Dec 2026) keeps off the page, in the spellings a source may store:
 * scheme-relative, a trailing-dot host, upper case. No component may render one of these as a link.
 */
export const OUTSIDE_API_URLS = [
  'https://e-licitatie.ro/api-pub/NoticeCommon/GetCANoticeList/',
  'https://e-licitatie.ro/api-pub/Entity/getSUEntityView/7001',
  'http://statistici.insse.ro:8077/tempo-ins/matrix/POP107D?lang=ro',
  'https://mfe.gov.ro/pnrr-dashboard/generator/data/projects.json',
  'https://mfe.gov.ro/pnrr-dashboard/generator/data/20261015-progres_tehnic_proiecte.json.gz',
  'https://arcgis.mlpda.ro/arcgis/rest/services/pnccrs/FeatureServer/0/query?f=json',
  'https://proiecte.pnrr.gov.ro/api/transparency/transparency/budget?page=1',
  'https://data.gov.ro/api/3/action/package_show?id=pnrr',
  'https://pnrr.fonduri-ue.ro/ords/pnrr/mfe/proiecte',
  '//e-licitatie.ro/api-pub/NoticeCommon/GetCANoticeList/',
  'https://e-licitatie.ro./api-pub/NoticeCommon/GetCANoticeList/',
  'HTTPS://PROIECTE.PNRR.GOV.RO/API/x',
] as const

/** True when an `href` is one of the API addresses above, after the browser's own normalisation. */
export function isApiHref(href: string | null): boolean {
  if (!href) return false
  return OUTSIDE_API_URLS.some((url) => href === url) || /\/api-pub\/|\/tempo-ins\/|\/rest\/|\/ords\/|\/api\/|\.json(\.gz)?(\?|#|$)/i.test(href)
}
