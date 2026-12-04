import { isValidElement, type ReactNode } from 'react'
import { describe, expect, it } from 'vitest'
import { hundredOf } from '@/features/national-budget/home/hooks/use-person-data'
import { perResident } from '@/features/national-budget/home/lib/per-resident'
import { REVENUE_PARTS, SPENDING_PARTS, TOTAL_ITEMS, type YearView } from '@/features/national-budget/home/lib/home-data'
import { checkedTree } from '../render'
import { nationalBudgetShareData, SPENDING_PART_LABELS, type NationalBudgetShareFacts } from '../adapters/national-budget'
import { renderNationalBudgetBalance } from './national-budget'

const NB = ' '
const E = (name: string) => `mfin.bgc.expenditure.${name}`
const G = (value: number) => String(Math.round(value * 1e9))

const VIEW_2025: YearView = { year: 2025, partial: false, month: '2025-12', label: '2025', type: 'YEAR', basis: 'FULL_YEAR', previous: '2024', previousMonth: '2024-12', text: '2025' }

/** 2025 as production's page shows it (3 Dec 2026), in billions of lei; 2024 for the changes. */
const NOW: Record<string, string | null> = {
  [TOTAL_ITEMS.spending]: G(808.7),
  [TOTAL_ITEMS.revenue]: G(662.7),
  [TOTAL_ITEMS.balance]: G(-146.0),
  [E('social_assistance')]: G(250.9),
  [E('personnel')]: G(167.7),
  [E('goods_services')]: G(100.6),
  [E('nonfinancial_assets')]: G(64.0),
  [E('interest')]: G(50.5),
  [E('external_grant_projects')]: G(47.2),
  [E('other_transfers')]: G(36.6),
  [E('pnrr_grant_projects')]: G(28.8),
  [E('subsidies')]: G(12.5),
  [REVENUE_PARTS[0]]: G(208.0),
  [REVENUE_PARTS[1]]: G(133.9),
}
const BEFORE: Record<string, string | null> = {
  [TOTAL_ITEMS.spending]: G(728.7),
  [TOTAL_ITEMS.revenue]: G(576.3),
  [TOTAL_ITEMS.balance]: G(-152.7),
  [E('interest')]: G(36.3),
}
const FACTS: NationalBudgetShareFacts = { snapshot: 'e1.test', view: VIEW_2025, now: NOW, before: BEFORE, gdpBalanceShare: '-0.0765', complete: true }

function texts(node: ReactNode): string[] {
  if (node == null || typeof node === 'boolean') return []
  if (typeof node === 'string' || typeof node === 'number') return [String(node)]
  if (Array.isArray(node)) return node.flatMap(texts)
  if (!isValidElement<{ children?: ReactNode }>(node)) return []
  return texts(node.props.children)
}

describe('nationalBudgetShareData: the page\'s Bilanțul band, in the request\'s language', () => {
  it('states 2025 as the page does', () => {
    const data = nationalBudgetShareData({ facts: FACTS, locale: 'ro' })
    const perPerson = Math.round(perResident(NOW[TOTAL_ITEMS.spending]!, 2025)!)
    expect(data?.period).toBe('2025')
    expect(data?.spending).toBe(`808,7${NB}mld.${NB}lei`)
    expect(data?.spendingNote).toBe(`+11% față de 2024 · ${new Intl.NumberFormat('ro-RO').format(perPerson)}${NB}lei pe locuitor`)
    expect(data?.revenue).toEqual({ value: `662,7${NB}mld.${NB}lei`, change: '+15%' })
    expect(data?.balance).toEqual({ kind: 'deficit', value: `146,0${NB}mld.${NB}lei`, gdp: '7,65%' })
    expect(data?.interest).toEqual({ value: `50,5${NB}mld.${NB}lei`, change: '+39%' })
  })

  it('takes every 100 lei from the page\'s own apportioning, the four largest named and the rest together', () => {
    const data = nationalBudgetShareData({ facts: FACTS, locale: 'ro' })
    const named = SPENDING_PARTS.flatMap((key) => (NOW[key] ? [{ key, label: key, hint: null, exact: NOW[key]!, before: null, change: null }] : []))
    const page = hundredOf(NOW[TOTAL_ITEMS.spending]!, named, { label: 'rest', hint: '' })
    const top = page.filter((line) => !line.rest).slice(0, 4)
    expect(data?.uses.slice(0, 4).map((segment) => segment.share)).toEqual(top.map((line) => line.lei))
    expect(data?.uses[0]).toEqual({ label: SPENDING_PART_LABELS[E('social_assistance')]!.ro, share: 31 })
    expect(data?.uses[(data?.uses.length ?? 0) - 1]?.label).toBe('Altele')
    expect(data?.uses.reduce((sum, segment) => sum + segment.share, 0)).toBe(100)
  })

  it('names a surplus as a surplus, with no minus sign', () => {
    const data = nationalBudgetShareData({ facts: { ...FACTS, now: { ...NOW, [TOTAL_ITEMS.balance]: G(12.3) }, gdpBalanceShare: '0.0061' }, locale: 'ro' })
    expect(data?.balance).toEqual({ kind: 'surplus', value: `12,3${NB}mld.${NB}lei`, gdp: '0,61%' })
  })

  it('names the year in progress by its months, compared with the same months a year earlier', () => {
    const partial: YearView = { ...VIEW_2025, year: 2026, partial: true, month: '2026-10', label: '2026-10', type: 'MONTH', basis: 'YTD', previous: '2025-10', previousMonth: '2025-10', text: 'ianuarie–octombrie 2026' }
    const data = nationalBudgetShareData({ facts: { ...FACTS, view: partial }, locale: 'ro' })
    expect(data?.period).toBe('ianuarie–octombrie 2026')
    expect(data?.spendingNote?.startsWith('+11% față de aceleași luni din 2025')).toBe(true)
  })

  it('serves the static image without the year\'s spending', () => {
    expect(nationalBudgetShareData({ facts: { ...FACTS, now: { ...NOW, [TOTAL_ITEMS.spending]: null } }, locale: 'ro' })).toBeNull()
  })

  it('shows no 100-lei breakdown where the page shows none: without its revenue lines (review of Task 3, #1)', () => {
    const noRevenueLines = { ...NOW, [REVENUE_PARTS[0]]: null, [REVENUE_PARTS[1]]: null }
    expect(nationalBudgetShareData({ facts: { ...FACTS, now: noRevenueLines }, locale: 'ro' })?.uses).toEqual([])
    // Without revenue the page withholds the whole Bilanțul, and the image is the static one (review of Task 4, #6).
    expect(nationalBudgetShareData({ facts: { ...FACTS, now: { ...NOW, [TOTAL_ITEMS.revenue]: null } }, locale: 'ro' })).toBeNull()
  })

  it('rounds amounts on their exact digits, as the page does (review of Task 3, #2)', () => {
    expect(nationalBudgetShareData({ facts: { ...FACTS, now: { ...NOW, [TOTAL_ITEMS.spending]: '2049999999.99999999' } }, locale: 'ro' })?.spending).toBe(`2,0${NB}mld.${NB}lei`)
  })

  it('states no balance for a balanced budget, however it is spelled (review of Task 3, #3)', () => {
    expect(nationalBudgetShareData({ facts: { ...FACTS, now: { ...NOW, [TOTAL_ITEMS.balance]: '0.00' } }, locale: 'ro' })?.balance).toBeNull()
  })

  it('says a per-resident figure rests on a provisional population (review of Task 3, #4)', () => {
    const partial: YearView = { ...VIEW_2025, year: 2026, partial: true, month: '2026-10', label: '2026-10', type: 'MONTH', basis: 'YTD', previous: '2025-10', previousMonth: '2025-10', text: 'ianuarie–octombrie 2026' }
    expect(nationalBudgetShareData({ facts: { ...FACTS, view: partial }, locale: 'ro' })?.spendingNote).toContain('pe locuitor (populație provizorie)')
  })

  it('names the comparison on a figure when the headline has no change to name it (review of Task 3, #7)', () => {
    const data = nationalBudgetShareData({ facts: { ...FACTS, before: { ...BEFORE, [TOTAL_ITEMS.spending]: null } }, locale: 'ro' })
    expect(data?.revenue?.change).toBe('+15% față de 2024')
  })

  it('speaks English only when asked', () => {
    const data = nationalBudgetShareData({ facts: FACTS, locale: 'en' })
    expect(data?.spending).toBe(`808.7${NB}bn${NB}lei`)
    expect(data?.balance?.gdp).toBe('7.65%')
    expect(data?.uses[(data?.uses.length ?? 0) - 1]?.label).toBe('Other')
  })

  it('never calls the deficit a loan', () => {
    const data = nationalBudgetShareData({ facts: FACTS, locale: 'ro' })!
    const words = texts(checkedTree(renderNationalBudgetBalance({ data, locale: 'ro', assets: { logo: 'data:image/png;base64,AA==' } }))).join(' ')
    expect(words).toContain('Deficit bugetar (cash)')
    expect(words).not.toMatch(/împrumut/iu)
  })

  it('writes a surplus\'s label whole, beside the other two figures', () => {
    const data = nationalBudgetShareData({ facts: { ...FACTS, now: { ...NOW, [TOTAL_ITEMS.balance]: G(12.3) } }, locale: 'ro' })!
    const words = texts(checkedTree(renderNationalBudgetBalance({ data, locale: 'ro', assets: { logo: 'data:image/png;base64,AA==' } })))
    expect(words).toContain('Excedent bugetar (cash)')
  })
})
