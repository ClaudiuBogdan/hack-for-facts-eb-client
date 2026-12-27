import type { ReactNode } from 'react'
import { QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { createTestQueryClient } from '@/test/test-utils'
import { FIXTURE_CASE, FIXTURE_COURT, FIXTURE_YEAR, caseDetailFixture, caseSheetFixture, courtSheetFixture } from '../fixtures/judicial-fixtures'
import { JUSTICE_HUB_DEFAULTS } from '@/schemas/judicial'
import { ECHR_NEWEST } from '../lib/echr-years'
import { JUSTICE_HUB_SNAPSHOT } from '../lib/hub-snapshot'
import type { JusticeHubSnapshot } from '../lib/hub-snapshot-types'
import { dayText } from '../lib/judicial-format'
import { JusticeCasePage } from './case/justice-case-page'
import { JusticeCourtPage } from './court/justice-court-page'
import { JusticeHub, JusticeHubPage } from './hub/justice-hub-page'

/**
 * The pages as the server sends them: what the loader seeded (or the
 * snapshot, for the front door) is in the HTML, in the order a reader meets
 * it — and no party is named anywhere.
 */

vi.mock('@tanstack/react-router', () => ({
  Link: ({ children, to, params, search: _search, ...props }: { readonly children: ReactNode; readonly to: string; readonly params?: Record<string, string>; readonly search?: unknown }) => {
    let href = to
    for (const [key, value] of Object.entries(params ?? {})) href = href.replace(key === '_splat' ? /\$$/ : `$${key}`, value)
    return (
      <a href={href} {...props}>
        {children}
      </a>
    )
  },
  useNavigate: () => vi.fn(),
  useRouter: () => ({ routesById: {}, state: { matches: [] } }),
}))

// The pages' reads never land here: what they show is what the loader seeded.
vi.mock('../api/judicial-court-api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../api/judicial-court-api')>()),
  fetchCourtSheet: vi.fn(() => new Promise(() => undefined)),
  fetchCourtCases: vi.fn(() => new Promise(() => undefined)),
}))
vi.mock('../api/judicial-case-api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../api/judicial-case-api')>()),
  fetchCaseSheet: vi.fn(() => new Promise(() => undefined)),
}))
vi.mock('@/lib/utils', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/utils')>()), getUserLocale: () => 'ro' }))

const wrap = (node: ReactNode) => renderToStaticMarkup(<QueryClientProvider client={createTestQueryClient()}>{node}</QueryClientProvider>)

const text = (html: string) =>
  html
    .replace(/<!-- -->/g, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')

const inOrder = (page: string, parts: readonly string[]) => {
  let at = -1
  for (const part of parts) {
    const next = page.indexOf(part, at + 1)
    expect(next, part).toBeGreaterThan(at)
    at = next
  }
}

/** The snapshot with its day and its total pinned: a new read of the figures does not move these tests. */
const PINNED: JusticeHubSnapshot = {
  ...JUSTICE_HUB_SNAPSHOT,
  capturedAt: '2026-12-22',
  year: 2025,
  asOf: { portalModifiedAt: '2026-12-21T21:36:47.997Z', iccjArchiveDate: '2026-07-24' },
  cases: { ...JUSTICE_HUB_SNAPSHOT.cases, total: 7_330_336 },
  decisions: { ...JUSTICE_HUB_SNAPSHOT.decisions, readAt: '2026-10-07' },
}

/** The ECHR's documents run to a day of their own. */
const ECHR_TO = dayText(ECHR_NEWEST)

describe('the front door', () => {
  const html = wrap(<JusticeHub snapshot={PINNED} choices={{ ...JUSTICE_HUB_DEFAULTS }} onChoose={() => undefined} />)
  const page = text(html)

  it('asks its question, names the busiest courts and dates its source, then the bands in order', () => {
    inOrder(page, [
      'Ce judecă instanțele',
      '7,33 mil. de dosare de pe portalul instanțelor și din arhiva Înaltei Curți',
      'Cele mai încărcate instanțe, 2025',
      'Judecătoria Sectorului 1 București',
      // Said on the page, not behind the marker: the portal's cases have no one day they run to.
      'Din noiembrie 2026, instanțele trec pe rând la un portal nou, pe care nu îl citim încă. Cifrele din 2026 sunt incomplete.',
      'Sursa:',
      'portal.just.ro',
      'și arhiva ÎCCJ, până la 24 iulie 2026',
      'Dosare cu data din 2025',
      '7,33 mil. de dosare în total, cu arhiva ÎCCJ',
      // The ECHR's documents stop on another day than the courts' figures: said beside the number.
      `din 1998, documente până la ${ECHR_TO}`,
      'Cât se judecă în județul tău',
      'Ce se judecă',
      'Pe ce treaptă sunt dosarele',
      'Instanțele',
      'Dosarele, an de an',
      'Alte instanțe',
      'Hotărâri CEDO, pe ani',
      `2026: documente până la ${ECHR_TO}`,
      'Decizii CCR preluate, pe ani',
      // Not of the day the courts' figures were read.
      'Doar deciziile preluate până la 7 octombrie 2026',
    ])
  })

  it('draws no series of the source the API withholds', () => {
    expect(page).not.toMatch(/CNSC|Soluționare a Contestațiilor/u)
    expect(JUSTICE_HUB_SNAPSHOT.decisions).not.toHaveProperty('cnscByMonth')
  })

  it('links each court it names to its page, and leads to the analysis and the ECHR’s judgments', () => {
    expect(html).toContain('href="/justice/courts/JudecatoriaSECTORUL1BUCURESTI"')
    expect(html).toContain('href="/justice/analytics"')
    // The shortcut and the ECHR series' own link.
    expect(html.match(/href="\/justice\/echr"/gu)).toHaveLength(2)
  })

  it('shows each choice’s default when the address holds it unset or invalid', () => {
    const unset = text(wrap(<JusticeHubPage search={{ instante: undefined, materii: 'gresit' as never, nivel: undefined }} />))
    // The hero panel's default level and the matters' default scope still list their rows.
    expect(unset).toContain('Judecătoria Sectorului 1 București')
    expect(unset).toContain('Litigii cu profesioniștii')
  })
})

describe('the capture notes', () => {
  const open = async (node: ReactNode) => {
    const { container } = render(<QueryClientProvider client={createTestQueryClient()}>{node}</QueryClientProvider>)
    fireEvent.click(within(container).getByRole('button', { name: /Ce trebuie știut/u }))
    return (await screen.findByRole('dialog')).textContent ?? ''
  }

  it('says on the front door how the portal’s courts move, where the ÎCCJ’s archive stopped and when the page’s figures were read', async () => {
    const notes = await open(<JusticeHub snapshot={PINNED} choices={{ ...JUSTICE_HUB_DEFAULTS }} onChoose={() => undefined} />)
    expect(notes).toContain('Cifrele instanțelor au fost citite pe 22 decembrie 2026. Documentele CEDO merg până la '
      + `${ECHR_TO}; deciziile CCR au fost citite pe 7 octombrie 2026.`)
    expect(notes).toContain('Pagina fiecărei instanțe arată data celui mai nou dosar al ei.')
    expect(notes).toContain('Preluarea arhivei Înaltei Curți s-a oprit: ultima ei dată e din 24 iulie 2026.')
    expect(notes).not.toMatch(/Preluarea s-a oprit/u)
  })

  it('says of a portal court what is missing here after its move to the new portal', async () => {
    const notes = await open(<JusticeCourtPage code={FIXTURE_COURT} year={FIXTURE_YEAR} initialData={{ code: FIXTURE_COURT, year: FIXTURE_YEAR, court: courtSheetFixture() }} />)
    expect(notes).toContain('pe care nu îl citim încă: dosarele înregistrate după trecere lipsesc de aici, iar la cele vechi lipsesc ședințele și schimbările de etapă de după ea.')
    // The archive's own note is not the portal's.
    expect(notes).not.toContain('Preluarea s-a oprit')
  })

  it('says of a portal case held here that a moved court’s old cases stand still, and not of the ÎCCJ’s', async () => {
    const sheet = caseSheetFixture()
    const notes = await open(<JusticeCasePage code={FIXTURE_CASE.code} number={FIXTURE_CASE.number} initialData={{ ...FIXTURE_CASE, sheet }} />)
    expect(notes).toContain('dosarele înregistrate după trecere lipsesc de aici, iar la cele vechi lipsesc ședințele și schimbările de etapă de după ea.')
    cleanup()
    const archived = caseSheetFixture('read', { ...caseDetailFixture(), case: { ...caseDetailFixture().case, sourceSlug: 'iccj', institutionCode: 'InaltaCurtedeCasatiesiJustitie' } })
    expect(await open(<JusticeCasePage code="InaltaCurtedeCasatiesiJustitie" number={archived.case.caseNumber} initialData={{ code: 'InaltaCurtedeCasatiesiJustitie', number: archived.case.caseNumber, sheet: archived }} />)).not.toContain('portal nou')
  })
})

describe('a court', () => {
  const sheet = courtSheetFixture()
  const page = text(wrap(<JusticeCourtPage code={FIXTURE_COURT} year={FIXTURE_YEAR} initialData={{ code: FIXTURE_COURT, year: FIXTURE_YEAR, court: sheet }} />))

  const courtPage = (patch: Partial<typeof sheet>) => {
    const court = { ...sheet, ...patch }
    return <JusticeCourtPage code={FIXTURE_COURT} year={court.year} initialData={{ code: FIXTURE_COURT, year: court.year, court }} />
  }
  const pageOf = (patch: Partial<typeof sheet>) => text(wrap(courtPage(patch)))

  it('says of an incomplete year that it is, in the year menu, at its figure and on its bar', () => {
    inOrder(pageOf({ year: 2026 }), ['(an incomplet)', 'Dosare cu data din 2026', 'an incomplet;'])
    expect(page).not.toContain('an incomplet;')
    render(<QueryClientProvider client={createTestQueryClient()}>{courtPage({ year: 2026 })}</QueryClientProvider>)
    // The menu names its value once it is in the browser.
    expect(screen.getByRole('combobox', { name: 'Anul descris' }).textContent).toBe('2026, incomplet')
  })

  it('draws a court closed long ago to its last year, and no empty chart for one without cases', () => {
    const closed = { ...sheet, newestAt: '2016-05-05', years: [{ year: 2016, count: 7 }] }
    expect(pageOf(closed)).toContain('2016: 7')
    expect(pageOf({ newestAt: null, years: [], total: 0 })).not.toContain('după anul din portal')
  })

  it('says what it is and what it holds in the year, then its matters, stages, the courts under it and its cases', () => {
    inOrder(page, [
      'Tribunalul Sălaj',
      'Tribunal din județul Sălaj.',
      'În datele preluate are 2.632 de dosare cu data din 2025',
      'În circumscripția: Curtea de Apel Cluj',
      'Compară cu instanțele de același nivel',
      'Sursa:',
      `cel mai nou dosar: ${dayText(sheet.newestAt ?? '')}`,
      'Dosare cu data din 2025',
      'Ce se judecă',
      'Pe etape',
      'Alte etape',
      'Instanțele de sub ea',
      'Judecătoria Zalău',
      '4.365',
      'Dosarele',
    ])
  })

  it('says the children could not be counted when their read failed, never zero', () => {
    const partial = text(wrap(<JusticeCourtPage code={FIXTURE_COURT} year={FIXTURE_YEAR} initialData={{ code: FIXTURE_COURT, year: FIXTURE_YEAR, court: courtSheetFixture('failed') }} />))
    expect(partial).toContain('Dosarele lor nu au putut fi numărate acum')
  })

  it('says a court the API does not have was not found, in the captured data, not at the source (JC26-API-03)', () => {
    const missing = text(wrap(<JusticeCourtPage code="TribunalulNIMIC" year={FIXTURE_YEAR} initialData={{ code: 'TribunalulNIMIC', year: FIXTURE_YEAR, court: null }} />))
    expect(missing).toContain('Instanța nu a fost găsită')
    expect(missing).toContain('Datele preluate nu au o instanță cu codul TribunalulNIMIC.')
    expect(missing).not.toContain('Portalul instanțelor nu are')
  })
})

describe('a case', () => {
  const sheet = caseSheetFixture()
  const html = wrap(<JusticeCasePage code={FIXTURE_CASE.code} number={FIXTURE_CASE.number} initialData={{ ...FIXTURE_CASE, sheet }} />)
  const page = text(html)

  it('says what the captured data holds, never that the portal has nothing, for a case with no stored children (JC26-API-03)', () => {
    const empty = { ...sheet, hearings: [], appeals: [], parties: [], partyCount: 0, personPartyCount: 0 }
    const none = text(wrap(<JusticeCasePage code={FIXTURE_CASE.code} number={FIXTURE_CASE.number} initialData={{ ...FIXTURE_CASE, sheet: empty }} />))
    expect(none).toContain('Datele preluate nu au nicio ședință a acestui dosar.')
    expect(none).toContain('Datele preluate nu au nicio cale de atac declarată la acest dosar.')
    expect(none).toContain('Datele preluate nu au nicio parte a acestui dosar.')
    expect(none).not.toMatch(/Portalul nu (are|listează)/u)
  })

  it('never calls a hearing scheduled or a numbered document a judgment (JC26-API-03)', () => {
    // The source notes (outcomes withheld here, not unpublished at the source) open in the source line's popover.
    expect(page).not.toContain('programată')
    expect(page).not.toContain('hotărârea nr.')
    expect(page).not.toContain('Portalul nu are nicio ședință')
    expect(page).toContain('Ce s-a hotărât nu e afișat aici')
  })

  it('reads its court, number, object and facts, then hearings, appeals, parties, laws and the same file elsewhere', () => {
    inOrder(page, [
      'Curtea de Apel Constanța',
      'Dosarul 5180/118/2021/a3',
      '„procedura insolvenţei',
      'Sursa:',
      'Materia',
      'Faliment',
      'Ședințele',
      '1 ședință în datele preluate',
      'documentul nr. 75/2024',
      'Căile de atac',
      'Apel',
      'Părțile',
      'Intimat',
      '7 firme (4 SRL)',
      'Legile invocate',
      'Legea nr. 85/2014',
      'Același dosar la alte instanțe',
      'Tribunalul Constanța',
      'posibil',
    ])
  })

  it('says beside the same file elsewhere that files can be missing, and nothing where it has no link', () => {
    const sentence = 'Căutăm același număr de dosar doar între dosarele pe care le avem; pot lipsi dosare de la alte instanțe.'
    expect(page).toContain(sentence)
    const alone = { ...sheet, related: [], relatedUnlisted: 0 }
    expect(text(wrap(<JusticeCasePage code={FIXTURE_CASE.code} number={FIXTURE_CASE.number} initialData={{ ...FIXTURE_CASE, sheet: alone }} />))).not.toContain(sentence)
  })

  it('gives no day the portal’s data runs to, and asks of a missing case whether its court has moved', () => {
    expect(page).not.toContain('date până la')
    const missing = (code: string) => text(wrap(<JusticeCasePage code={code} number="1/2/2026" initialData={{ code, number: '1/2/2026', sheet: null }} />))
    expect(missing('TribunalulSALAJ')).toContain('dosarele înregistrate după trecere lipsesc de aici, iar la cele vechi lipsesc ședințele și schimbările de etapă de după ea.')
    expect(missing('InaltaCurtedeCasatiesiJustitie')).not.toContain('portal nou')
  })

  it('marks a hearing after the case’s own last change as of unknown status, and says from when', () => {
    const detail = caseDetailFixture()
    const moved = caseSheetFixture('read', {
      ...detail,
      case: { ...detail.case, latestSourceModifiedAt: '2026-11-05T10:00:00.000Z' },
      hearings: ['2026-10-01T09:00:00.000Z', '2026-12-10T09:00:00.000Z'].map((hearingAt, hearingIndex) => ({ hearingIndex, hearingAt, panel: 'C3', pronouncementDate: null, documentNumber: null, documentDate: null })),
    })
    const shown = text(wrap(<JusticeCasePage code={FIXTURE_CASE.code} number={FIXTURE_CASE.number} initialData={{ ...FIXTURE_CASE, sheet: moved }} />))
    expect(shown.match(/stare necunoscută/gu)).toHaveLength(1)
    expect(shown).toContain('după ultima modificare preluată a dosarului (5 noiembrie 2026)')
    expect(page).not.toContain('stare necunoscută')
  })

  it('links the law to the legislation registry and the other case to its page', () => {
    expect(html).toContain('href="/legislation/acts/56661"')
    expect(html).toContain('href="/justice/cases/TribunalulCONSTANTA/5180/118/2021"')
  })

  it('says what the ÎCCJ archive does not carry as the archive’s, never as the portal’s', () => {
    const detail = caseDetailFixture()
    const iccj = caseSheetFixture('read', {
      ...detail,
      case: { ...detail.case, sourceSlug: 'iccj', institutionCode: 'InaltaCurtedeCasatiesiJustitie', object: null },
      hearings: [],
      appeals: [],
      parties: [],
      lineage: [],
    })
    const page = text(wrap(<JusticeCasePage code="InaltaCurtedeCasatiesiJustitie" number={iccj.case.caseNumber} initialData={{ code: 'InaltaCurtedeCasatiesiJustitie', number: iccj.case.caseNumber, sheet: iccj }} />))
    inOrder(page, [
      'Arhiva Înaltei Curți nu dă obiectul dosarelor ei.',
      'arhiva Înaltei Curți de Casație și Justiție',
      'Data din arhiva ÎCCJ',
      'Arhiva Înaltei Curți nu dă ședințele dosarelor ei.',
      'Arhiva Înaltei Curți nu dă căile de atac ale dosarelor ei.',
      'Arhiva Înaltei Curți nu dă părțile dosarelor ei.',
    ])
    expect(page).not.toContain('Portalul nu')
  })

  it('counts persons by role and never names a party', () => {
    const detail = caseDetailFixture()
    const withPersons = caseSheetFixture('read', {
      ...detail,
      parties: [...detail.parties, { partyIndex: 99, partyKind: 'person', roleNormalized: 'parat', legalForm: null }],
    })
    const personPage = text(wrap(<JusticeCasePage code={FIXTURE_CASE.code} number={FIXTURE_CASE.number} initialData={{ ...FIXTURE_CASE, sheet: withPersons }} />))
    expect(personPage).toContain('Pârât')
    expect(personPage).toContain('1 persoană fizică')
  })
})
