import { describe, expect, it, vi } from 'vitest'

// `msg` is mocked to the interpolated Romanian source (`src/test/mocks/lingui-core-macro.ts`); the stand-in translator
// marks English, as in the entity markdown's tests.
const { translatorFor } = vi.hoisted(() => ({
  translatorFor: vi.fn((locale: string) => ({ _: (message: string) => (locale === 'en' ? `[en] ${message}` : message) })),
}))
vi.mock('@/lib/i18n', () => ({ translatorFor }))

import type { CompanyProcurementRead } from '../lib/company-procurement-read'
import { companyProfile, financialYear } from '../lib/company-profile.fixture'
import { admittedQualification } from '../mocks/fixtures/qualification'
import { buildCompanyProfileModel } from '../lib/company-profile-model'
import { statusText } from '../lib/company-profile-text'
import { buildCompanySeoSnapshot } from '../seo/company-seo-snapshot'
import { hasCompanyMarkdown, renderCompanyMarkdown, type CompanyMarkdownExtras, type CompanyMarkdownLoaderData } from './company-markdown'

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

  it('escapes a pipe in a table cell once, so the row keeps its columns (GFM reads `\\\\|` as a break)', () => {
    const row = { id: '12345', grain: 'direct_acquisition', date: '2025-03-01', authority: { cui: '10755066', name: 'PRIMARIA A | B' }, title: 'Reparații | etapa 2', valueRon: 1_000, framework: false }
    const direct = READ.directAcquisitions.status === 'ready' ? READ.directAcquisitions.value : null
    const read = { ...READ, directAcquisitions: { status: 'ready', value: { ...direct, recent: [row] } } } as unknown as CompanyProcurementRead
    const markdown = render({ payers: { status: 'ok', read, directWithheld: false } })
    const line = markdown.split('\n').find((text) => text.includes('etapa 2')) ?? ''
    expect(line).toContain('](' + SITE + '/procurement/direct-acquisitions/12345)')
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
    const payers = section(render({ payers: { status: 'ok', read: READ, directWithheld: true } }), 'Cine plătește')
    expect(payers).toContain('### Contracte')
    expect(payers).not.toMatch(/PRIMARIA|Achiziții directe|achiziții directe/u)
  })
})
