import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, within } from '@/test/test-utils'
import { EntityPopulationBadge } from '@/components/entities/entity-population-badge'
import { EvidenceLink } from '@/components/shared/procurement-data/evidence-link'
import { SourceProvenanceDrawer } from '@/components/shared/procurement-data/source-provenance-drawer'
import { PnrrLiveSourcesPage } from '@/features/pnrr/components/live/PnrrLivePages'
import { SourceProvenanceDrawer as InvestmentEvidenceDrawer } from '@/features/public-investments/components/SourceProvenanceDrawer'
import { MOCK_EVIDENCE_DETAILS } from '@/features/public-investments/mocks/public-investments-mock-data'
import { isApiHref, OUTSIDE_API_URLS } from './outside-api-urls'

/**
 * Owner, 5 Dec 2026: a link to an outside source's API or webservice is not for readers. Whatever address the data
 * brings — e-licitatie `api-pub`, INS `tempo-ins/matrix`, a `.json` file, an ArcGIS `rest` service, CKAN or
 * `proiecte.pnrr.gov.ro` `api`, in any spelling — none of these components draws it as a link. The data reaching them
 * here skips the response schemas on purpose: this is the check at the point of drawing.
 */

const mocks = vi.hoisted(() => ({ pnrr: {} as Record<string, unknown>, evidence: vi.fn() }))

vi.mock('@tanstack/react-router', () => ({
  Link: ({ children, to }: { readonly children: ReactNode; readonly to: string }) => <a href={to}>{children}</a>,
}))

vi.mock('@/features/pnrr/hooks/use-pnrr-live-data', () => ({
  usePnrrLiveStatus: () => ({
    data: {
      pnrrCurrentRelease: {
        releaseId: 'pnrr-release-v1:fixture', releaseKind: 'mipe_scoped', state: 'served', sourceSnapshotAt: null, completedAt: null, limitation: null, lanes: [],
      },
      pnrrCapabilities: [],
    },
    isLoading: false,
    error: null,
  }),
  usePnrrLiveFundingCalls: () => mocks.pnrr['calls'],
  usePnrrLiveFundingApplications: () => mocks.pnrr['applications'],
  usePnrrLiveProgramRevisions: () => mocks.pnrr['revisions'],
  usePnrrLiveCatalogResources: () => mocks.pnrr['catalog'],
  usePnrrLiveDocumentReferences: () => mocks.pnrr['documents'],
}))

vi.mock('@/features/public-investments/hooks/use-public-investments-data', () => ({
  useEvidenceDetail: () => mocks.evidence(),
}))

function hrefs(container: HTMLElement): string[] {
  return Array.from(container.querySelectorAll('a')).map((anchor) => anchor.getAttribute('href') ?? '')
}

function apiHrefs(container: HTMLElement): string[] {
  return hrefs(container).filter(isApiHref)
}

const pages = <T,>(nodes: readonly T[]) => ({
  data: { pages: [{ edges: nodes.map((node) => ({ node })) }] },
  isLoading: false,
  error: null,
  hasNextPage: false,
  isFetchingNextPage: false,
  fetchNextPage: vi.fn(),
})

const EUR_LEX_PDF = 'https://eur-lex.europa.eu/legal-content/RO/TXT/PDF/?uri=CELEX:32021R0241'

describe('no outside API address is ever a link', () => {
  beforeEach(() => {
    const urls = [...OUTSIDE_API_URLS]
    mocks.pnrr = {
      revisions: pages([...urls, EUR_LEX_PDF].map((sourceUrl, index) => ({
        revisionId: `r${index}`, legalReference: `Revision ${index}`, legalStatus: 'adopted', isCurrentAdopted: false, effectiveDate: null,
        sourceAuthority: 'EU', identifierScheme: 'CELEX', celex: null, documentCount: 1, textReadyDocumentCount: 1, ocrRequiredDocumentCount: 0, sourceUrl,
      }))),
      calls: pages(urls.map((sourceUrl, index) => ({ callId: `c${index}`, title: `Call ${index}`, budgetRon: null, totalEligibleValueRon: null, sourceUrl }))),
      applications: pages(urls.map((sourceUrl, index) => ({
        listingId: `l${index}`, callId: null, sourceRequestCallId: null, applicantName: `Applicant ${index}`, applicantCui: null, completenessStatus: 'complete', sourceUrl,
      }))),
      catalog: pages(urls.map((sourceUrl, index) => ({ resourceId: `k${index}`, resourceName: `Resource ${index}`, format: 'CSV', mimeType: null, datastoreActive: false, fileUrl: null, sourceUrl }))),
      documents: pages(urls.map((sourceUrl, index) => ({
        documentKey: `d${index}`, fileName: `Document ${index}`, documentType: null, mimeType: null, extractionState: 'pending', hasObjectCustody: false, programRevisionId: null, sourceUrl,
      }))),
    }
  })

  it.each(OUTSIDE_API_URLS)('procurement EvidenceLink: %s', (url) => {
    const { container } = render(<EvidenceLink href={url} />)
    expect(apiHrefs(container)).toEqual([])
  })

  it.each(OUTSIDE_API_URLS)('procurement provenance drawer: %s', (url) => {
    render(<SourceProvenanceDrawer provenance={{ sourceLabel: 'SEAP', sourceUrl: url, scraperRef: 'ref', retrievedAt: null, publishedAt: null, parserNotes: [] }} />)
    fireEvent.click(screen.getByRole('button', { name: /Proveniență/i }))
    expect(apiHrefs(within(screen.getByRole('dialog')).getByText('SEAP').closest('div') ?? document.body)).toEqual([])
    expect(apiHrefs(document.body)).toEqual([])
  })

  it.each(OUTSIDE_API_URLS)('population badge: %s', (url) => {
    const entity = {
      is_territorial_executive: true,
      uat: { population: 1000 },
      annualPopulation: { territoryId: 1, year: 2025, population: 1000, metadata: { sourceYearMin: 2025, sourceYearMax: 2025, maxCarryAge: 0, carriedCount: 0, provisionalCount: 0, sourceUrl: url } },
    }
    const { container } = render(<EntityPopulationBadge entity={entity as never} locale="ro" />)
    expect(apiHrefs(container)).toEqual([])
  })

  it('PNRR sources page: calls, applications, revisions, catalog and documents, with a document kept as a link', () => {
    const { container } = render(<PnrrLiveSourcesPage />)
    expect(apiHrefs(container)).toEqual([])
    expect(hrefs(container)).toContain(EUR_LEX_PDF)
    expect(screen.getByText('Call 0')).toBeInTheDocument()
    // A card without a link still names its publisher (root, 5 Dec 2026: plain text, the source's name).
    expect(within(screen.getByText('Call 0').closest('div') as HTMLElement).getByText('proiecte.pnrr.gov.ro')).toBeInTheDocument()
    expect(within(screen.getByText('Resource 0').closest('div') as HTMLElement).getByText('data.gov.ro')).toBeInTheDocument()
  })

  it.each(OUTSIDE_API_URLS)('public investments evidence drawer: %s', (url) => {
    const detail = Object.values(MOCK_EVIDENCE_DETAILS)[0]
    mocks.evidence.mockReturnValue({ data: { ...detail, ref: { ...detail?.ref, sourceUrl: url, sourceUrlKind: 'workbook' } }, isLoading: false, isBlocked: false })
    render(<InvestmentEvidenceDrawer sourceRowKey="row" onClose={vi.fn()} />)
    expect(apiHrefs(document.body)).toEqual([])
  })
})
