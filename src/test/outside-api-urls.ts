/**
 * Every outside API shape the owner's rule (5 Dec 2026) keeps off the page, in the spellings a source may store:
 * scheme-relative, backslashed, a trailing-dot host, upper case, percent-encoded, a JSON answer asked for in the
 * query. No component may render one of these as a link.
 */
export const OUTSIDE_API_URLS = [
  'https://e-licitatie.ro/api-pub/NoticeCommon/GetCANoticeList/',
  'https://e-licitatie.ro/api-pub/Entity/getSUEntityView/7001',
  'https://e-licitatie.ro/api-pub/files/acq/a.pdf',
  'http://statistici.insse.ro:8077/tempo-ins/matrix/POP107D?lang=ro',
  'https://mfe.gov.ro/pnrr-dashboard/generator/data/projects.json',
  'https://mfe.gov.ro/pnrr-dashboard/generator/data/20261015-progres_tehnic_proiecte.json.gz',
  'https://mfe.gov.ro/pnrr-dashboard/generator/data/projects?f=json',
  'https://arcgis.mlpda.ro/arcgis/rest/services/pnccrs/FeatureServer/0/query?f=json',
  'https://proiecte.pnrr.gov.ro/api/transparency/transparency/budget?page=1',
  'https://data.gov.ro/api/3/action/package_show?id=pnrr',
  'https://pnrr.fonduri-ue.ro/ords/pnrr/mfe/proiecte',
  'https://api.example.org/v1/projects',
  '//e-licitatie.ro/api-pub/NoticeCommon/GetCANoticeList/',
  '\\\\e-licitatie.ro\\api-pub\\NoticeCommon\\GetCANoticeList',
  'https://e-licitatie.ro./api-pub/NoticeCommon/GetCANoticeList/',
  'https://e-licitatie.ro/%41pi-pub/NoticeCommon/GetCANoticeList/',
  'HTTPS://PROIECTE.PNRR.GOV.RO/API/x',
] as const

/** True when an `href` is one of the API addresses above, or has the shape of one. */
export function isApiHref(href: string | null): boolean {
  if (!href) return false
  return (
    OUTSIDE_API_URLS.some((url) => href === url) ||
    /[/\\](api-pub|tempo-ins|rest|ords|api)[/\\]|%41pi|\.json(\.gz)?(\?|#|$)|[?&](f|format)=p?json|\/\/api\./i.test(href)
  )
}
