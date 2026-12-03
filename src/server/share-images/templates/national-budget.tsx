// Share image for /national-budget: the year's whole public budget, as the page's Bilanțul band states it (the owner,
// 3 Dec 2026: the "Balance" variant; per resident stays a quiet note, "not as that big"). The data comes from
// `nationalBudgetShareData` (adapters/national-budget.ts), already in the request's language.
import type { ReactElement } from 'react'
import type { ShareImageAssets, ShareImageLocale } from '../types'
import { contentWidth, Figures, Headline, ShareCanvas, Spacer, SQUARE_SAFE_WIDTH, Stack100, type Figure, type StackSegment } from './parts'
import { SHARE_THEMES } from './theme'

export type NationalBudgetShareData = {
  /** Every read answered: only then is the image cached (`ShareTemplate.complete`). */
  readonly complete: boolean
  /** „2025", or the year in progress: „ianuarie–octombrie 2026". */
  readonly period: string
  readonly spending: string
  /** „+11% față de 2024 · 42.468 lei pe locuitor". */
  readonly spendingNote: string | null
  readonly revenue: { readonly value: string; readonly change: string | null } | null
  /** The cash balance as printed, by its kind: never a signed amount, never „împrumut". */
  readonly balance: { readonly kind: 'deficit' | 'surplus'; readonly value: string; readonly gdp: string | null } | null
  readonly interest: { readonly value: string; readonly change: string | null } | null
  /** The page's 100-lei spending lines: the four largest, then the rest together. */
  readonly uses: readonly StackSegment[]
}

const TEXT = {
  ro: {
    section: 'Bugetul național',
    source: 'Ministerul Finanțelor',
    spent: (period: string) => `au cheltuit bugetele publice în ${period}`,
    uses: 'Din fiecare 100 de lei cheltuiți',
    revenue: 'Încasări',
    deficit: 'Deficit bugetar (cash)',
    surplus: 'Excedent bugetar (cash)',
    gdp: (share: string) => `${share}\u00a0din\u00a0PIB`,
    interest: 'Dobânzi la datorie',
  },
  en: {
    section: 'National budget',
    source: 'Ministry of Finance',
    spent: (period: string) => `spent by the public budgets in ${period}`,
    uses: 'Out of every 100 lei spent',
    revenue: 'Revenue',
    deficit: 'Cash budget deficit',
    surplus: 'Cash budget surplus',
    gdp: (share: string) => `${share}\u00a0of\u00a0GDP`,
    interest: 'Interest on debt',
  },
} as const

export function renderNationalBudgetBalance({ data, locale, assets }: { readonly data: NationalBudgetShareData; readonly locale: ShareImageLocale; readonly assets: ShareImageAssets }): ReactElement {
  const text = TEXT[locale]
  const theme = SHARE_THEMES.split
  const width = contentWidth()
  const figures: Figure[] = [
    ...(data.revenue ? [{ label: text.revenue, value: data.revenue.value, ...(data.revenue.change ? { note: data.revenue.change } : {}) }] : []),
    ...(data.balance ? [{ label: data.balance.kind === 'deficit' ? text.deficit : text.surplus, value: data.balance.value, ...(data.balance.gdp ? { note: text.gdp(data.balance.gdp) } : {}) }] : []),
    ...(data.interest ? [{ label: text.interest, value: data.interest.value, ...(data.interest.change ? { note: data.interest.change } : {}) }] : []),
  ]
  return (
    <ShareCanvas chrome={{ theme, logo: assets.logo, section: text.section, period: data.period, source: text.source }}>
      <Headline theme={theme} width={Math.min(width, SQUARE_SAFE_WIDTH)} size={124} figure={{ value: data.spending, label: text.spent(data.period), ...(data.spendingNote ? { note: data.spendingNote } : {}) }} />
      <Spacer />
      {data.uses.length > 1 ? <Stack100 theme={theme} width={width} title={text.uses} segments={data.uses} /> : null}
      <Spacer />
      {figures.length > 0 ? <Figures theme={theme} figures={figures} /> : null}
    </ShareCanvas>
  )
}
