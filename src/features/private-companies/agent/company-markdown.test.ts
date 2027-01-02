import { describe, expect, it, vi } from 'vitest'

// `msg` is mocked to the interpolated Romanian source (`src/test/mocks/lingui-core-macro.ts`); the stand-in translator
// marks English, as in the entity markdown's tests.
const { translatorFor } = vi.hoisted(() => ({
  translatorFor: vi.fn((locale: string) => ({ _: (message: string) => (locale === 'en' ? `[en] ${message}` : message) })),
}))
vi.mock('@/lib/i18n', async (importOriginal) => ({ ...(await importOriginal<object>()), translatorFor }))

import type { CompanyProcurementRead } from '../lib/company-procurement-read'
import { companyProfile, financialYear } from '../lib/company-profile.fixture'
import { admittedQualification } from '../mocks/fixtures/qualification'
import { buildCompanyProfileModel } from '../lib/company-profile-model'
import { awardsLede, recordsWindow, statusText } from '../lib/company-profile-text'
import { buildCompanySeoSnapshot } from '../seo/company-seo-snapshot'
import { hasCompanyMarkdown, renderCompanyMarkdown, type CompanyMarkdownExtras, type CompanyMarkdownLoaderData } from './company-markdown'

// Exercise the planned rollout even while the deployed switch remains off.
vi.mock('@/features/procurement/lib/purchase-records-search', () => ({ PURCHASE_RECORDS_IN_SEARCH: true }))

/**
 * `/companies/$cui` for agents (contract C8; companies-profile-plan §2): written from the loader's profile, no React
 * render, only what the page prints (C13), the statements year by year with their gaps, public money with PNRR
 * commitments kept apart, the full activity list (D2), and the payers read for markdown only (Q1).
 */

const SITE = 'https://transparenta.eu'
const NOW = new Date('2026-11-30T12:00:00Z')

const PROFILE = companyProfile({
  legalName: 'FIRMA | DE [TEST] SRL',
  financials: [
    financialYear(2022, { turnover: 1_200_000, netProfit: 50_000, netLoss: 0, employees: 12, summary: null }),
    financialYear(2024, { turnover: 1_800_000, netProfit: 0, netLoss: 20_000, employees: 15, summary: null }),
  ],
  publicMoney: {
    totalRon: null,
    flowCount: 0,
    byFlowType: [
      { flowType: 'procurement_contract', totalRon: 514_500, count: 7 },
      { flowType: 'direct_acquisition', totalRon: 3_400, count: 2 },
      { flowType: 'pnrr_commitment', totalRon: 900_000, count: 1 },
    ],
    byYear: [
      { year: 2024, flowType: 'procurement_contract', totalRon: 514_500, count: 7 },
      { year: 2025, flowType: 'direct_acquisition', totalRon: 3_400, count: 2 },
    ],
  },
})

function loaderData(profile = PROFILE): CompanyMarkdownLoaderData {
  return { cui: '22202108', profile, seo: buildCompanySeoSnapshot(profile, '22202108') }
}

const HEAD = { title: 'Firma de Test SRL — CUI 22202108 — Transparenta.eu', description: 'Firma de test.', canonical: `${SITE}/companies/22202108` }

/** The section under a `## heading`, up to the next one. */
function section(markdown: string, heading: string): string {
  const start = markdown.indexOf(`## ${heading}`)
  if (start < 0) return ''
  const next = markdown.indexOf('\n## ', start + 3)
  return markdown.slice(start, next < 0 ? undefined : next)
}

function render(extras?: CompanyMarkdownExtras, data = loaderData()) {
  return renderCompanyMarkdown({ loaderData: data, head: HEAD, locale: 'ro', siteUrl: SITE, search: '', extras, now: NOW })
}

const READ: CompanyProcurementRead = {
  window: { from: '2025-01', to: '2025-06' },
  directAcquisitions: {
    status: 'ready',
    value: {
      stats: { count: 2, withValue: 2, firstMonth: '2025-01', lastMonth: '2025-06', authoritiesRankedBy: 'value' },
      topAuthorities: [{ cui: '10755066', name: 'PRIMARIA <X>', amountRon: 3_400, count: 2 }],
      topCategories: [],
      recent: [],
    },
  },
  contracts: { status: 'ready', value: null },
} as unknown as CompanyProcurementRead

describe('hasCompanyMarkdown', () => {
  it('covers an open company the server rendered', () => {
    expect(hasCompanyMarkdown(loaderData())).toBe(true)
  })

  it('covers no closed company, no shell past the deadline, no client navigation', () => {
    const closed = { ...PROFILE, registry: { ...PROFILE.registry, profile: PROFILE.registry.profile ? { ...PROFILE.registry.profile, legalPersonEligibility: 'excluded' as const } : null } }
    expect(hasCompanyMarkdown(loaderData(closed))).toBe(false)
    expect(hasCompanyMarkdown({ cui: '22202108', ssrStatus: 'timed-out' })).toBe(false)
    expect(hasCompanyMarkdown({ cui: '22202108' })).toBe(false)
  })
})

describe('renderCompanyMarkdown', () => {
  const markdown = render()

  it('opens with front matter naming the page, its canonical, language, CUI and currency', () => {
    const front = markdown.split('\n---\n')[0]
    expect(front).toContain(`title: ${JSON.stringify(HEAD.title)}`)
    expect(front).toContain(`canonical: "${SITE}/companies/22202108"`)
    expect(front).toContain('language: ro')
    expect(front).toContain('cui: "22202108"')
    expect(front).toContain('currency: RON')
    expect(front).toContain('retrieved: 2026-11-30T12:00:00.000Z')
  })

  it('escapes the name the data holds', () => {
    expect(markdown).toMatch(/^# .*\\\| .*\\\[Test\\\]/mu)
  })

  it('lists every year from the first statement to the last, a missing one as a gap', () => {
    const rows = section(markdown, 'Situațiile financiare').split('\n').filter((line) => /^\| 202[2-4] \|/u.test(line))
    expect(rows).toHaveLength(3)
    expect(rows[1]).toMatch(/^\| 2023 \| — \| — \| — \|/u)
    expect(rows[2]).toContain('15')
  })

  it('keeps PNRR commitments apart from payments', () => {
    expect(markdown).toMatch(/angajament/iu)
    const moneyRows = markdown.split('\n').filter((line) => /^\| 202[45]/u.test(line) && /lei/u.test(line))
    for (const row of moneyRows) expect(row).not.toMatch(/900/u)
  })

  it('never calls an admitted profit the net result: a held result year shows its profit in its own column', () => {
    const held = financialYear(2024, { turnover: 2_000_000, netProfit: 120_000, employees: 7, summary: null })
    const profile = companyProfile({
      financials: [
        financialYear(2023, { turnover: 1_000_000, netProfit: 40_000, netLoss: 0, employees: 9, summary: null }),
        { ...held, qualification: admittedQualification(held, { gross_loss: 'held_profile', net_loss: 'missing', net_result: 'held_profile' }) },
      ],
    })
    const table = section(render(undefined, loaderData(profile)), 'Situațiile financiare')
    expect(table).toContain('| Rezultat net | Profit net |')
    expect(table).toMatch(/^\| 2023 \| 1\.000\.000 lei \| 40\.000 lei \| — \|/mu)
    expect(table).toMatch(/^\| 2024 \| 2\.000\.000 lei \| — \| 120\.000 lei \|/mu)
  })

  it('has no profit column where every bottom line is a net result', () => {
    expect(section(markdown, 'Situațiile financiare')).not.toContain('Profit net')
  })

  it('lists the years held only on the IFRS form, marked as the chart marks them', () => {
    const profile = companyProfile({ financials: [], ifrsFormYears: [{ fiscalYear: 2014, publisher: 'mfp', turnover: '5000', netResult: '-100', employees: '7', sourceUrl: null }] })
    expect(section(render(undefined, loaderData(profile)), 'Situațiile financiare')).toContain('| 2014 | 5.000 lei | -100 lei | 7 | Ministerul Finanțelor · Raportat pe formularul IFRS |')
  })

  it('says the registry status as the page’s head chip says it, never the raw registry name', () => {
    const status = statusText(buildCompanyProfileModel(PROFILE, { now: NOW }))
    expect(markdown).toContain(`Stare: ${status}`)
    expect(status).toMatch(/^\p{Lu}/u)
  })

  it('names ANAF’s tax data as a source only with a tax answer', () => {
    const SOURCE = '- Datele fiscale publice ale ANAF.'
    const without = companyProfile({ fiscal: { vatPayer: null, inactive: null, recorded: false, asOfDate: null, fiscalCaen: null } })
    expect(markdown).toContain(SOURCE)
    expect(render(undefined, loaderData(without))).not.toContain(SOURCE)
  })

  it('names ANAF’s fiscal CAEN code as the page does, never a declared main activity', () => {
    expect(markdown).toMatch(/^Cod CAEN fiscal ANAF: 5610/mu)
    expect(markdown).not.toMatch(/activitat\p{L}* principal/iu)
  })

  it('has no direct-purchase column when no year has a direct purchase (CSEO-034)', () => {
    const money = section(render({ payers: { status: 'ok', read: READ } }, loaderData(companyProfile({ publicMoney: { ...PROFILE.publicMoney!, byFlowType: PROFILE.publicMoney!.byFlowType.filter((flow) => flow.flowType !== 'direct_acquisition'), byYear: PROFILE.publicMoney!.byYear.filter((row) => row.flowType !== 'direct_acquisition') } }))), 'Bani publici')
    expect(money).toContain('514.500 lei')
    expect(money).not.toContain('în tranșe')
    expect(money).not.toMatch(/achiziți\p{L}* direct/iu)
  })

  it('names PNRR payment records as such, with a correction and a year below zero explained', () => {
    const money = (second: number) =>
      section(
        render(
          undefined,
          loaderData(
            companyProfile({
              publicMoney: {
                totalRon: null,
                flowCount: 0,
                byFlowType: [{ flowType: 'pnrr_payment', totalRon: 1_000 + second, count: 3 }],
                byYear: [
                  { year: 2023, flowType: 'pnrr_payment', totalRon: 1_000, count: 2 },
                  { year: 2024, flowType: 'pnrr_payment', totalRon: second, count: 1 },
                ],
              },
            }),
          ),
        ),
        'Bani publici',
      )
    const negative = money(-400)
    expect(negative).toMatch(/Plăți PNRR \(sume publicate de minister\), 2023–2024: 600 lei \(3 înregistrări de plată\)/u)
    expect(negative).toContain('O plată corectată poate apărea în mai multe înregistrări')
    expect(negative).toContain('Un an poate fi negativ')
    // Said once, for past years too: no year here is the running one.
    expect(negative.split('Ministerul publică plățile PNRR în tranșe: cele mai recente pot lipsi.')).toHaveLength(2)
    expect(money(400)).not.toContain('Un an poate fi negativ')
  })

  it('prints a published zero as 0 lei, never as a missing value', () => {
    const publicMoney = {
      totalRon: null,
      flowCount: 0,
      byFlowType: [{ flowType: 'pnrr_payment', totalRon: 0, count: 2, knownCount: 2 }],
      byYear: [{ year: 2023, flowType: 'pnrr_payment', totalRon: 0, count: 2, knownCount: 2 }],
    }
    const money = section(render(undefined, loaderData(companyProfile({ publicMoney }))), 'Bani publici')
    expect(money).toMatch(/^\| 2023 \| — \| 0 lei \|$/mu)
    expect(money).toContain('2023: 0 lei (2 înregistrări de plată)')
    expect(money).not.toContain('valoare nepublicată')
  })

  it('names PNRR commitments with no published value, never dropping them', () => {
    const profile = companyProfile({
      publicMoney: {
        totalRon: null,
        flowCount: 0,
        byFlowType: [
          { flowType: 'procurement_contract', totalRon: 514_500, count: 7 },
          { flowType: 'pnrr_commitment', totalRon: null, count: 2 },
        ],
        byYear: [{ year: 2024, flowType: 'procurement_contract', totalRon: 514_500, count: 7 }],
      },
    })
    expect(section(render(undefined, loaderData(profile)), 'Bani publici')).toContain('Angajamente PNRR, de valoare nepublicată: obligații asumate')
  })

  it('says the day of the ministry’s list the commitments come from, and nothing when it is not known', () => {
    const money = (pnrrCommitmentsAsOf?: string) => section(render(undefined, loaderData({ ...PROFILE, publicMoney: { ...PROFILE.publicMoney!, pnrrCommitmentsAsOf } })), 'Bani publici')
    expect(money('2026-03-01')).toMatch(/^- Angajamente PNRR, .+\n {2}- din lista ministerului din 1 \p{L}+ 2026$/mu)
    expect(money()).not.toContain('lista ministerului')
  })

  it('names each activity group’s CAEN edition: the same code means different things in Rev.2 and Rev.3 (CSEO-015)', () => {
    const activities = section(markdown, 'Activități înregistrate')
    expect(activities).toMatch(/^### .+ \(CAEN Rev\.2\)$/mu)
    const headings = activities.split('\n').filter((line) => line.startsWith('### '))
    expect(headings.length).toBeGreaterThan(0)
  })

  it('names the edition once where the group’s own label already does (a Rev.1 division by its number; CSEO-036)', () => {
    const profile = companyProfile({ caenActivities: [{ code: '1105', rev: 'rev1', label: 'Fabricarea berii', source: 'onrc', classState: 'class' }] })
    const activities = section(render(undefined, loaderData(profile)), 'Activități înregistrate')
    const heading = activities.split('\n').find((line) => line.startsWith('### ')) ?? ''
    expect(heading).toContain('CAEN Rev.1')
    expect(heading.match(/CAEN Rev\.1/gu)).toHaveLength(1)
  })

  it('carries the full activity list', () => {
    for (const activity of PROFILE.caenActivities) expect(markdown).toContain(activity.code)
  })

  it('carries nothing the page does not print', () => {
    expect(markdown).not.toMatch(/organizationId|cui:22202108|scopeKey|sourceSnapshotId|matchConfidence/u)
  })

  it('names its other forms', () => {
    expect(markdown).toContain(`(${SITE}/companies/22202108)`)
    expect(markdown).toContain(`${SITE}/ai/companies-parameters.json`)
    expect(markdown).toContain(`${SITE}/llms.txt`)
  })
})

describe('the payers (markdown only, Q1)', () => {
  it('lists who paid, escaped', () => {
    const markdown = render({ payers: { status: 'ok', read: READ } })
    expect(markdown).toMatch(/PRIMARIA \\<X\\>/u)
  })

  it.each([
    ['direct_acquisition', 'Achiziție directă', '/procurement/direct-acquisitions/12345'],
    ['contract', 'Obiectul înregistrării', '/procurement/contract-awards/12345'],
  ] as const)('uses the public label for %s when individual pages can enter search', (grain, named, path) => {
    const row = { id: '12345', grain, date: '2025-03-01', authority: { cui: '10755066', name: 'PRIMARIA A' }, title: 'Obiectul înregistrării', valueRon: 1_000, framework: false }
    const direct = READ.directAcquisitions.status === 'ready' ? READ.directAcquisitions.value : null
    const read = { ...READ, directAcquisitions: { status: 'ready', value: { ...direct, recent: [row] } } } as unknown as CompanyProcurementRead
    const line = render({ payers: { status: 'ok', read } }).split('\n').find((text) => text.includes(path)) ?? ''
    expect(line).toContain(`[${named}](${SITE}${path})`)
    // The day, the buyer and the value stand as before.
    expect(line).toMatch(/2025-03-01 \| PRIMARIA A \|/u)
    if (grain === 'direct_acquisition') {
      expect(line).not.toContain('Obiectul înregistrării')
      const en = renderCompanyMarkdown({
        loaderData: loaderData(), head: HEAD, locale: 'en', siteUrl: SITE, search: '', now: NOW,
        extras: { payers: { status: 'ok', read } },
      })
      expect(en).not.toContain('Obiectul înregistrării')
      expect(en).toContain(`[[en] Achiziție directă](${SITE}${path}?lang=en)`)
    }
  })

  it('escapes a pipe in a table cell once, so the row keeps its columns (GFM reads `\\\\|` as a break)', () => {
    const row = { id: '12345', grain: 'contract', date: '2025-03-01', authority: { cui: '10755066', name: 'PRIMARIA A | B' }, title: 'Reparații | etapa 2', valueRon: 1_000, framework: false }
    const direct = READ.directAcquisitions.status === 'ready' ? READ.directAcquisitions.value : null
    const read = { ...READ, directAcquisitions: { status: 'ready', value: { ...direct, recent: [row] } } } as unknown as CompanyProcurementRead
    const markdown = render({ payers: { status: 'ok', read } })
    const line = markdown.split('\n').find((text) => text.includes('etapa 2')) ?? ''
    expect(line).toContain('](' + SITE + '/procurement/contract-awards/12345)')
    expect(line).toContain('Reparații \\| etapa 2')
    expect(line).toContain('PRIMARIA A \\| B')
    expect(markdown).not.toContain('\\\\|')
  })

  it('takes its public money from its own read, as the server’s page render reads the profile without it', () => {
    // The loader's profile: read without its money (owner, 11 December 2026), marked so.
    const unread = loaderData({ ...PROFILE, publicMoney: null, publicMoneyUnread: true })
    const payers = { status: 'unreadable' } as const
    const shown = section(render({ payers, money: { status: 'ready', data: PROFILE.publicMoney } }, unread), 'Bani publici')
    expect(shown).toContain('514.500 lei')
    expect(render({ payers, money: { status: 'ready', data: PROFILE.publicMoney } }, unread)).toContain('Banii publici: SEAP')
    // Its read failed or ran out of time, or no read was given: said so, never a missing section read as "none".
    for (const extras of [{ payers, money: { status: 'failed' } } as const, { payers }, undefined]) {
      const markdown = render(extras, unread)
      expect(section(markdown, 'Bani publici')).toMatch(/Banii publici ai firmei nu au putut fi citiți acum/u)
      expect(markdown).not.toContain('514.500 lei')
    }
    // The list's own number holds early 2018: the note stands beside it where no sum above carries it.
    const old = { ...READ, directAcquisitions: { ...READ.directAcquisitions, value: { ...(READ.directAcquisitions as { value: object }).value, stats: { count: 121, withValue: 121, firstMonth: '2018-02', lastMonth: '2026-10', authoritiesRankedBy: 'value' } } } } as unknown as CompanyProcurementRead
    expect(render({ payers: { status: 'ok', read: old }, money: { status: 'failed' } }, unread).match(/portalul vechi SEAP înregistra/gu)).toHaveLength(1)
    expect(render({ payers: { status: 'ok', read: READ }, money: { status: 'failed' } }, unread)).not.toContain('portalul vechi SEAP')
    // Where the sums above carry it, once for both.
    const sums = { ...PROFILE.publicMoney!, byYear: [...PROFILE.publicMoney!.byYear, { year: 2018, flowType: 'direct_acquisition', totalRon: 900, count: 9 }] }
    expect(render({ payers: { status: 'ok', read: old }, money: { status: 'ready', data: sums } }, unread).match(/portalul vechi SEAP înregistra/gu)).toHaveLength(1)
    // A company with no public money, read so: no section, as before.
    expect(section(render({ payers, money: { status: 'ready', data: null } }, unread), 'Bani publici')).toBe('')
  })

  it('says a read it could not make, never "none"', () => {
    const markdown = render({ payers: { status: 'unreadable' } })
    expect(markdown).toMatch(/nu au putut fi citiți acum/u)
  })

  it('shows the direct purchases of the profile whether or not the payers were read', () => {
    for (const extras of [undefined, { payers: { status: 'unreadable' } } as const, { payers: { status: 'ok', read: READ } } as const]) {
      const shown = section(render(extras), 'Bani publici')
      expect(shown).toContain('Achiziții directe')
      expect(shown).toContain('3.400 lei')
    }
  })
})

/**
 * The page counts the firm's SEAP records twice: the totals under „Bani publici" (every year in the data) and the
 * lists that name buyers. The awards are counted apart from their total and need not agree with it, so each sentence
 * names its own set. The direct purchases are one source's: the list says which of its records the total leaves out.
 */
describe('the total and the lists, each named for what it counts', () => {
  const direct = READ.directAcquisitions.status === 'ready' ? READ.directAcquisitions.value : null
  const awards = { count: 28, withValue: 27, awardsAsOf: '2026-11-28', floor: '2018-01-01', recent: [] }
  const read = (patch: object) => ({ payers: { status: 'ok', read: { ...READ, ...patch } as unknown as CompanyProcurementRead } }) as const
  const buyers = (extras: CompanyMarkdownExtras, data = loaderData()) => section(render(extras, data), 'Cine cumpără de la firmă (SEAP)')
  const noDirect = { status: 'ready', value: { ...direct, stats: { ...direct?.stats, count: 0, firstMonth: null, lastMonth: null }, topAuthorities: [], recent: [] } }

  it('names the years and the kind of record each total counts', () => {
    const money = section(render(), 'Bani publici')
    expect(money).toContain('- Contracte de achiziție publică, 2024: 514.500 lei (7 contracte)')
    expect(money).toContain('- Achiziții directe, 2025: 3.400 lei (2 achiziții directe)')
    const undated = { ...PROFILE.publicMoney!, byYear: [...PROFILE.publicMoney!.byYear, { year: 2007, flowType: 'procurement_contract', totalRon: 1, count: 1 }, { year: null, flowType: 'procurement_contract', totalRon: 0, count: 1 }] }
    expect(section(render(undefined, loaderData({ ...PROFILE, publicMoney: undated })), 'Bani publici')).toContain('- Contracte de achiziție publică, 2007–2024 și fără an: 514.500 lei (7 contracte)')
  })

  it('says why the number of purchases of early 2018 does not compare, only with a purchase in 2018 (owner, 25 December 2026)', () => {
    const since = (year: number) => ({ ...PROFILE.publicMoney!, byYear: [...PROFILE.publicMoney!.byYear, { year, flowType: 'direct_acquisition', totalRon: null, count: 1 }] })
    const money = (year: number) => section(render(undefined, loaderData({ ...PROFILE, publicMoney: since(year) })), 'Bani publici')
    expect(money(2018)).toContain('portalul vechi SEAP înregistra fiecare produs ca achiziție separată')
    expect(money(2019)).not.toContain('portalul vechi SEAP')
  })

  it('says SEAP values are awards, and calls no buyer a payer', () => {
    const markdown = render(read({}))
    expect(section(markdown, 'Bani publici')).toContain('Valorile din SEAP sunt cele atribuite, nu ce s-a plătit efectiv.')
    expect(markdown).not.toMatch(/plătește|plătitori/iu)
  })

  it('says a list without records as a list, beside the total it does not cover', () => {
    const said = buyers(read({ contracts: { status: 'ready', value: null } }))
    expect(said).toContain('Lista contractelor atribuite nu are înregistrări publicate pentru acest CUI. Totalul de la „Bani publici” (7 contracte) e numărat separat și nu se adună cu lista.')
    // No answer about the code and a count of zero read the same: the API does not say which it is.
    expect(buyers(read({ contracts: { status: 'ready', value: { ...awards, count: 0, withValue: 0 } } }))).toBe(said)
    expect(said).not.toContain('SEAP nu listează')
  })

  it('counts the listed awards in the page’s own words, from the list’s first year, beside the total', () => {
    const said = buyers(read({ contracts: { status: 'ready', value: awards } }))
    expect(awardsLede(awards)).toMatch(/^Din 2018, SEAP numește firma câștigătoare în 28 de contracte atribuite\. .*Date până la 28 nov\.? 2026\.$/iu)
    expect(said).toContain(`${awardsLede(awards)} Totalul de la „Bani publici” (7 contracte) e numărat separat și nu se adună cu lista.`)
  })

  it('says no date when the awards’ own is not known, never the day the API last wrote', () => {
    const undated = { ...awards, awardsAsOf: null }
    expect(awardsLede(undated)).toBe('Din 2018, SEAP numește firma câștigătoare în 28 de contracte atribuite. Valoarea e publicată pentru 27 din 28 de contracte atribuite.')
    expect(buyers(read({ contracts: { status: 'ready', value: undated } }))).not.toContain('Date până la')
  })

  it('has no list of direct purchases where the page has no tab for one', () => {
    const said = buyers(read({ directAcquisitions: noDirect }))
    expect(said).not.toMatch(/achiziți\p{L}* direct/iu)
  })

  it('says which of the direct purchases listed count in the sums, and their months', () => {
    const listed = (count: number, withValue: number | null) => buyers(read({ directAcquisitions: { status: 'ready', value: { ...direct, stats: { ...direct?.stats, count, withValue } } } }))
    const said = listed(6_713, 6_349)
    const window = recordsWindow({ firstMonth: '2025-01', lastMonth: '2025-06' })
    expect(window).toMatch(/^Înregistrările firmei în SEAP, .+ 2025 – .+ 2025\.$/u)
    // The list also holds the purchases that were refused or expired: its count is no count of purchases made.
    expect(said).toContain(`Lista cuprinde 6.713 înregistrări, iar în sume intră 6.349; restul: refuzate, expirate sau fără valoare confirmată. ${window}`)
    for (const all of [listed(4, 4), listed(4, null)]) expect(all).toContain(`4 înregistrări. ${window}`)
    expect(said).not.toMatch(/achiziții directe\) e numărat separat/u)
  })

  it('speaks of no total where the page shows none', () => {
    const none = loaderData({ ...PROFILE, publicMoney: null })
    expect(buyers(read({ directAcquisitions: noDirect }), none)).not.toContain('Bani publici')
    const unread = loaderData({ ...PROFILE, publicMoney: null, publicMoneyUnread: true })
    expect(buyers({ ...read({ directAcquisitions: noDirect }), money: { status: 'failed' } }, unread)).not.toContain('Bani publici')
  })
})

describe('the period of the direct purchases', () => {
  const COVERED = { from: '2018-01-01', through: '2026-12-16', shown: true }
  const NONE_SHOWN = { ...COVERED, shown: false }
  const nothing = { status: 'ok', read: { ...READ, window: { from: null, to: null }, directAcquisitions: { status: 'ready', value: { stats: { count: 0, withValue: 0, firstMonth: null, lastMonth: null, authoritiesRankedBy: 'value' }, topAuthorities: [], topCategories: [], recent: [] } } } } as const

  it('is said under the sums, the years before it marked as left out', () => {
    const publicMoney = { ...PROFILE.publicMoney!, byYear: [...PROFILE.publicMoney!.byYear, { year: 2017, flowType: 'procurement_contract', totalRon: 1_000, count: 1 }], directPurchases: COVERED }
    const money = section(render(undefined, loaderData(companyProfile({ publicMoney }))), 'Bani publici')
    expect(money).toMatch(/^Achizițiile directe sunt numărate din 2018 până la 16 \p{L}+ 2026; anii de dinainte nu intră în sume\.$/mu)
    expect(money).toMatch(/^\| 2017 \| 1\.000 lei \| neincluse \| — \|$/mu)
    expect(money).toMatch(/^\| 2018 \| — \| — \| — \|$/mu)
  })

  it('says that none is shown, in place of a list', () => {
    const contracts = { ...PROFILE.publicMoney!, byFlowType: PROFILE.publicMoney!.byFlowType.filter((flow) => flow.flowType !== 'direct_acquisition'), byYear: PROFILE.publicMoney!.byYear.filter((row) => row.flowType !== 'direct_acquisition'), directPurchases: NONE_SHOWN }
    const markdown = render({ payers: nothing }, loaderData(companyProfile({ publicMoney: contracts })))
    expect(section(markdown, 'Cine cumpără')).toContain('### Achiziții directe\n\nNu arătăm achiziții directe ale firmei din 2018 încoace; anii de dinainte nu sunt incluși.')
    expect(markdown).not.toMatch(/nu are achiziții|nu apare/u)
  })

  it('says one text where nothing is shown, and no empty lists', () => {
    const none = { totalRon: null, flowCount: 0, byFlowType: [], byYear: [], directPurchases: NONE_SHOWN }
    const markdown = render({ payers: nothing }, loaderData(companyProfile({ publicMoney: none })))
    expect(section(markdown, 'Bani publici').trim()).toBe(
      '## Bani publici\n\nNu arătăm contracte publice, plăți din PNRR sau achiziții directe ale firmei. Achizițiile directe sunt din 2018 încoace; anii de dinainte nu sunt incluși.',
    )
    expect(markdown).not.toContain('## Cine cumpără')
    // The payers unread: nothing is said to be missing.
    expect(render({ payers: { status: 'unreadable' } }, loaderData(companyProfile({ publicMoney: none })))).not.toContain('Nu arătăm')
  })
})
