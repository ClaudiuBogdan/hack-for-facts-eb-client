import { describe, expect, it, vi } from 'vitest'

// `msg` is mocked to the interpolated Romanian source (`src/test/mocks/lingui-core-macro.ts`); the stand-in translator
// marks English, as in the entity markdown's tests.
const { translatorFor } = vi.hoisted(() => ({
  translatorFor: vi.fn((locale: string) => ({ _: (message: string) => (locale === 'en' ? `[en] ${message}` : message) })),
}))
vi.mock('@/lib/i18n', () => ({ translatorFor }))

import type { CompanyProcurementRead } from '../lib/company-procurement-read'
import { companyProfile, financialYear } from '../lib/company-profile.fixture'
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

  it('says a read it could not make, never "none"', () => {
    const markdown = render({ payers: { status: 'unreadable' } })
    expect(markdown).toMatch(/nu au putut fi citiți acum/u)
  })

  it('says nothing about direct purchases when withheld', () => {
    const payers = section(render({ payers: { status: 'ok', read: READ, directWithheld: true } }), 'Cine plătește')
    expect(payers).toContain('### Contracte')
    expect(payers).not.toMatch(/PRIMARIA|Achiziții directe|achiziții directe/u)
  })
})
