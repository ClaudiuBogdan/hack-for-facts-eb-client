import { describe, expect, it } from 'vitest'
import {
  pnrrCatalogResourceSchema,
  pnrrDashboardObservationSchema,
  pnrrDocumentReferenceSchema,
  pnrrFundingApplicationListingSchema,
  pnrrFundingCallSchema,
  pnrrProgramRevisionSchema,
  pnrrProjectSchema,
} from '@/schemas/pnrr-live'
import { pnrrSourcePageUrl } from './pnrr-source-url'
import { PNRR_MIPE_SOURCE_URL } from './snapshot'

const PROJECTS_JSON = 'https://mfe.gov.ro/pnrr-dashboard/generator/data/projects.json'
const PROJECTS_JSON_GZ = 'https://mfe.gov.ro/pnrr-dashboard/generator/data/20261015-progres_tehnic_proiecte.json.gz'
const EUR_LEX_PDF = 'https://eur-lex.europa.eu/legal-content/RO/TXT/PDF/?uri=CELEX:32021R0241'

/** Owner, 5 Dec 2026: MIPE's data files are not for readers; the project's source is MIPE's dashboard page. */
describe('pnrrSourcePageUrl', () => {
  it('sends a MIPE data file, or no address, to the dashboard page', () => {
    expect(pnrrSourcePageUrl(PROJECTS_JSON)).toBe(PNRR_MIPE_SOURCE_URL)
    expect(pnrrSourcePageUrl(PROJECTS_JSON_GZ)).toBe(PNRR_MIPE_SOURCE_URL)
    expect(pnrrSourcePageUrl(null)).toBe(PNRR_MIPE_SOURCE_URL)
  })

  it('opens the dashboard for any address: the links and the CSV say “MIPE dashboard”, so nothing else may open', () => {
    expect(pnrrSourcePageUrl('https://mfe.gov.ro/pnrr/')).toBe(PNRR_MIPE_SOURCE_URL)
  })
})

describe('PNRR response schemas: the addresses the query cache keeps', () => {
  it('holds the dashboard page for a project, never MIPE’s JSON file', () => {
    expect(pnrrProjectSchema.shape.sourceUrl.parse(PROJECTS_JSON)).toBe(PNRR_MIPE_SOURCE_URL)
    expect(pnrrDashboardObservationSchema.shape.sourceUrl.parse(PROJECTS_JSON_GZ)).toBe(PNRR_MIPE_SOURCE_URL)
  })

  it.each([
    ['funding call', pnrrFundingCallSchema.shape.sourceUrl, 'https://proiecte.pnrr.gov.ro/api/transparency/transparency/budget?page=1'],
    ['application listing', pnrrFundingApplicationListingSchema.shape.sourceUrl, 'https://proiecte.pnrr.gov.ro/api/acquisition-announcement-transparency/anunt-achizitie/1'],
    ['catalog resource', pnrrCatalogResourceSchema.shape.sourceUrl, 'https://data.gov.ro/api/3/action/package_show?id=pnrr'],
    ['document reference', pnrrDocumentReferenceSchema.shape.sourceUrl, 'https://proiecte.pnrr.gov.ro/api/document/list'],
    ['program revision', pnrrProgramRevisionSchema.shape.sourceUrl, 'https://pnrr.fonduri-ue.ro/ords/pnrr/mfe/revizii'],
  ] as const)('drops the %s’s API address and keeps its document', (_name, sourceUrl, api) => {
    expect(sourceUrl.parse(api)).toBeNull()
    expect(sourceUrl.parse(EUR_LEX_PDF)).toBe(EUR_LEX_PDF)
  })

  it('keeps a catalog resource’s downloadable file, and drops a file address that is an API', () => {
    const fileUrl = pnrrCatalogResourceSchema.shape.fileUrl
    expect(fileUrl.parse('https://data.gov.ro/dataset/x/resource/y/download/pnrr.csv')).toBe('https://data.gov.ro/dataset/x/resource/y/download/pnrr.csv')
    expect(fileUrl.parse('https://data.gov.ro/api/3/action/resource_show?id=y')).toBeNull()
    expect(fileUrl.parse(null)).toBeNull()
  })
})
