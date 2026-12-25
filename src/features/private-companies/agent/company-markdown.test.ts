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

  it('has no direct-purchase column when no year has a direct purchase (D6: the API drops a withheld code’s; CSEO-034)', () => {
    const money = section(render({ payers: { status: 'ok', read: READ, directWithheld: false } }, loaderData(companyProfile({ publicMoney: { ...PROFILE.publicMoney!, byFlowType: PROFILE.publicMoney!.byFlowType.filter((flow) => flow.flowType !== 'direct_acquisition'), byYear: PROFILE.publicMoney!.byYear.filter((row) => row.flowType !== 'direct_acquisition') } }))), 'Bani publici')
    expect(money).toContain('514.500 lei')
    expect(money).not.toMatch(/achiziți\p{L}* direct/iu)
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
    const markdown = render({ payers: { status: 'ok', read: READ, directWithheld: false } })
    expect(markdown).toMatch(/PRIMARIA \\<X\\>/u)
  })

  it.each([
    ['direct_acquisition', 'Achiziție directă', '/procurement/direct-acquisitions/12345'],
    ['contract', 'Obiectul înregistrării', '/procurement/contract-awards/12345'],
  ] as const)('uses the public label for %s when individual pages can enter search', (grain, named, path) => {
    const row = { id: '12345', grain, date: '2025-03-01', authority: { cui: '10755066', name: 'PRIMARIA A' }, title: 'Obiectul înregistrării', valueRon: 1_000, framework: false }
    const direct = READ.directAcquisitions.status === 'ready' ? READ.directAcquisitions.value : null
    const read = { ...READ, directAcquisitions: { status: 'ready', value: { ...direct, recent: [row] } } } as unknown as CompanyProcurementRead
    const line = render({ payers: { status: 'ok', read, directWithheld: false } }).split('\n').find((text) => text.includes(path)) ?? ''
    expect(line).toContain(`[${named}](${SITE}${path})`)
    // The day, the buyer and the value stand as before.
    expect(line).toMatch(/2025-03-01 \| PRIMARIA A \|/u)
    if (grain === 'direct_acquisition') {
      expect(line).not.toContain('Obiectul înregistrării')
      const en = renderCompanyMarkdown({
        loaderData: loaderData(), head: HEAD, locale: 'en', siteUrl: SITE, search: '', now: NOW,
        extras: { payers: { status: 'ok', read, directWithheld: false } },
      })
      expect(en).not.toContain('Obiectul înregistrării')
      expect(en).toContain(`[[en] Achiziție directă](${SITE}${path}?lang=en)`)
    }
  })

  it('escapes a pipe in a table cell once, so the row keeps its columns (GFM reads `\\\\|` as a break)', () => {
    const row = { id: '12345', grain: 'contract', date: '2025-03-01', authority: { cui: '10755066', name: 'PRIMARIA A | B' }, title: 'Reparații | etapa 2', valueRon: 1_000, framework: false }
    const direct = READ.directAcquisitions.status === 'ready' ? READ.directAcquisitions.value : null
    const read = { ...READ, directAcquisitions: { status: 'ready', value: { ...direct, recent: [row] } } } as unknown as CompanyProcurementRead
    const markdown = render({ payers: { status: 'ok', read, directWithheld: false } })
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
    // A company with no public money, read so: no section, as before.
    expect(section(render({ payers, money: { status: 'ready', data: null } }, unread), 'Bani publici')).toBe('')
  })

  it('says a read it could not make, never "none"', () => {
    const markdown = render({ payers: { status: 'unreadable' } })
    expect(markdown).toMatch(/nu au putut fi citiți acum/u)
  })

  it('leaves out the profile’s direct purchases when the payer read says the code is withheld (PROC-DG0B)', () => {
    // The API's public money already drops a D6-withheld code's direct money; an unread or busy payer read keeps them.
    for (const extras of [undefined, { payers: { status: 'unreadable' } } as const, { payers: { status: 'ok', read: READ, directWithheld: false } } as const]) {
      const shown = section(render(extras), 'Bani publici')
      expect(shown).toContain('Achiziții directe')
      expect(shown).toContain('3.400 lei')
    }
    const money = section(render({ payers: { status: 'ok', read: READ, directWithheld: true } }), 'Bani publici')
    expect(money).toContain('514.500 lei')
    expect(money).not.toMatch(/achiziți\p{L}* direct/iu)
    expect(money).not.toContain('3.400')
    // A year that held only direct purchases is no row: a row of dashes would still say something was there.
    expect(money).not.toMatch(/^\| 2025/mu)
  })

  it('says nothing about direct purchases when withheld', () => {
    const payers = section(render({ payers: { status: 'ok', read: READ, directWithheld: true } }), 'Cine cumpără')
    expect(payers).toContain('### Contracte')
    expect(payers).not.toMatch(/PRIMARIA|Achiziții directe|achiziții directe/u)
  })
})

/**
 * The page counts the firm's SEAP records twice: the totals under „Bani publici" (every year in the data) and the
 * lists that name buyers (awards from the list's first day; the release's direct purchases). They are counted
 * separately and need not agree, so each sentence names its own set and none says "none" where the other counts some.
 */
describe('two counts of the same records, never read against each other', () => {
  const direct = READ.directAcquisitions.status === 'ready' ? READ.directAcquisitions.value : null
  const awards = { count: 28, withValue: 27, dataAsOf: '2026-12-23T12:21:17.023808Z', floor: '2018-01-01', recent: [] }
  const read = (patch: object) => ({ payers: { status: 'ok', read: { ...READ, ...patch } as unknown as CompanyProcurementRead, directWithheld: false } }) as const
  const buyers = (extras: CompanyMarkdownExtras, data = loaderData()) => section(render(extras, data), 'Cine cumpără de la firmă (SEAP)')
  const noDirect = { status: 'ready', value: { ...direct, stats: { ...direct?.stats, count: 0, firstMonth: null, lastMonth: null }, topAuthorities: [], recent: [] } }

  it('names the years and the kind of record each total counts', () => {
    const money = section(render(), 'Bani publici')
    expect(money).toContain('- Contracte de achiziție publică, 2024: 514.500 lei (7 contracte)')
    expect(money).toContain('- Achiziții directe, 2025: 3.400 lei (2 achiziții directe)')
    const undated = { ...PROFILE.publicMoney!, byYear: [...PROFILE.publicMoney!.byYear, { year: 2007, flowType: 'procurement_contract', totalRon: 1, count: 1 }, { year: null, flowType: 'procurement_contract', totalRon: 0, count: 1 }] }
    expect(section(render(undefined, loaderData({ ...PROFILE, publicMoney: undated })), 'Bani publici')).toContain('- Contracte de achiziție publică, 2007–2024 și fără an: 514.500 lei (7 contracte)')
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
    expect(awardsLede(awards)).toMatch(/^Din 2018, SEAP numește firma câștigătoare în 28 de contracte atribuite\. .*Date până la 23 .+ 2026\.$/u)
    expect(said).toContain(`${awardsLede(awards)} Totalul de la „Bani publici” (7 contracte) e numărat separat și nu se adună cu lista.`)
    expect(said).not.toContain('T12:21')
  })

  it('never counts zero direct purchases beside a total that counts some', () => {
    const said = buyers(read({ directAcquisitions: noDirect }))
    expect(said).toContain('Lista achizițiilor directe nu are înregistrări publicate pentru acest CUI. Totalul de la „Bani publici” (2 achiziții directe) e numărat separat și nu se adună cu lista.')
    expect(said).not.toMatch(/\b0 achiziții/u)
  })

  it('says which of the direct purchases listed count in the sums, and their months, beside the total', () => {
    const listed = (count: number, withValue: number | null) => buyers(read({ directAcquisitions: { status: 'ready', value: { ...direct, stats: { ...direct?.stats, count, withValue } } } }))
    const said = listed(6_713, 6_349)
    const window = recordsWindow({ firstMonth: '2025-01', lastMonth: '2025-06' })
    expect(window).toMatch(/^Înregistrările firmei în SEAP, .+ 2025 – .+ 2025\.$/u)
    // The list also holds the purchases that were refused or expired: its count is no count of purchases made.
    expect(said).toContain(`Lista cuprinde 6.713 achiziții directe, iar în sume intră 6.349; restul: refuzate, expirate sau fără valoare confirmată. ${window} Totalul de la „Bani publici” (2 achiziții directe) e numărat separat și nu se adună cu lista.`)
    for (const all of [listed(4, 4), listed(4, null)]) expect(all).toContain(`4 achiziții directe. ${window} Totalul`)
  })

  it('speaks of no total where the page shows none', () => {
    const none = loaderData({ ...PROFILE, publicMoney: null })
    expect(buyers(read({ directAcquisitions: noDirect }), none)).not.toContain('Bani publici')
    const unread = loaderData({ ...PROFILE, publicMoney: null, publicMoneyUnread: true })
    expect(buyers({ ...read({ directAcquisitions: noDirect }), money: { status: 'failed' } }, unread)).not.toContain('Bani publici')
    // A total the page leaves out (`directWithheld`) is not named beside the list either.
    expect(buyers({ payers: { status: 'ok', read: READ, directWithheld: true } })).not.toContain('achiziții directe')
  })
})
