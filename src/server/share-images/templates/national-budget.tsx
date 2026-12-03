// Share image for /national-budget: the year's whole public budget, not one per-person figure (owner, 3 Dec 2026:
// per capita may appear, just not as the large figure).
// Variant "balance": what the public budgets spent, what every 100 lei went on, then income, deficit and interest.
// Variant "deficit": the cash deficit as a share of GDP, year by year.
// Phone rule: the image shows at about a third of its size, so nothing that must be read is under ~22px.
import type { ReactElement } from 'react'
import { contentWidth, Bars, Figures, Headline, ShareCanvas, Spacer, SQUARE_SAFE_WIDTH, Stack100, type BarPoint, type ShareImageLocale, type StackSegment } from './parts'
import type { ShareTheme } from './theme'

export type NationalBudgetShareData = {
  readonly year: number
  readonly spending: string
  readonly spendingChange: string
  readonly income: string
  readonly incomeChange: string
  readonly deficit: string
  readonly deficitGdp: string
  readonly deficitPerResident: string
  readonly interest: string
  readonly interestChange: string
  readonly perResident: string
  /** The page's 100-lei rows, largest first, the rest folded into one "other" row; at most four. */
  readonly uses: readonly StackSegment[]
  readonly deficitSeries: readonly BarPoint[]
}

const NBSP = '\u00a0'

const TEXT = {
  ro: {
    section: 'Bugetul național',
    source: 'Ministerul Finanțelor',
    spent: (year: number) => `au cheltuit bugetele publice în ${year}`,
    change: (value: string) => `${value} față de anul anterior`,
    perResident: (value: string) => `${value} pe locuitor`,
    gdp: (value: string) => `${value}${NBSP}din${NBSP}PIB`,
    uses: 'Din fiecare 100 de lei cheltuiți',
    deficitLabel: (year: number) => `din PIB, deficitul bugetar (cash) în ${year}`,
    deficitChart: 'Deficitul, % din PIB, din 2006',
    spending: 'Cheltuieli',
    revenue: 'Încasări',
    deficit: 'Deficit bugetar (cash)',
    interest: 'Dobânzi la datorie',
  },
  en: {
    section: 'National budget',
    source: 'Ministry of Finance',
    spent: (year: number) => `spent by the public budgets in ${year}`,
    change: (value: string) => `${value} on the year before`,
    perResident: (value: string) => `${value} per resident`,
    gdp: (value: string) => `${value}${NBSP}of${NBSP}GDP`,
    uses: 'Out of every 100 lei spent',
    deficitLabel: (year: number) => `of GDP, the cash budget deficit in ${year}`,
    deficitChart: 'Deficit, % of GDP, since 2006',
    spending: 'Spending',
    revenue: 'Revenue',
    deficit: 'Cash budget deficit',
    interest: 'Interest on debt',
  },
} as const

type RenderInput = { readonly data: NationalBudgetShareData; readonly locale: ShareImageLocale; readonly theme: ShareTheme; readonly logo: string }

export function renderNationalBudgetBalance({ data, locale, theme, logo }: RenderInput): ReactElement {
  const text = TEXT[locale]
  const width = contentWidth()
  return (
    <ShareCanvas chrome={{ theme, logo, section: text.section, period: String(data.year), source: text.source }}>
      <Headline theme={theme} width={Math.min(width, SQUARE_SAFE_WIDTH)} size={124} figure={{ value: data.spending, label: text.spent(data.year), note: `${text.change(data.spendingChange)} · ${text.perResident(data.perResident)}` }} />
      <Spacer />
      <Stack100 theme={theme} width={width} title={text.uses} segments={data.uses} />
      <Spacer />
      <Figures
        theme={theme}
        figures={[
          { label: text.revenue, value: data.income, note: data.incomeChange },
          { label: text.deficit, value: data.deficit, note: text.gdp(data.deficitGdp) },
          { label: text.interest, value: data.interest, note: data.interestChange },
        ]}
      />
    </ShareCanvas>
  )
}

export function renderNationalBudgetDeficit({ data, locale, theme, logo }: RenderInput): ReactElement {
  const text = TEXT[locale]
  const width = contentWidth()
  const chartWidth = Math.round(width * 0.4)
  return (
    <ShareCanvas chrome={{ theme, logo, section: text.section, period: String(data.year), source: text.source }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end' }}>
        <Headline theme={theme} width={width - chartWidth - 30} size={170} figure={{ value: data.deficitGdp, label: text.deficitLabel(data.year), note: data.deficit }} />
        <Bars theme={theme} points={data.deficitSeries} width={chartWidth} height={250} caption={text.deficitChart} />
      </div>
      <Spacer />
      <Figures
        theme={theme}
        figures={[
          { label: text.spending, value: data.spending, note: data.spendingChange },
          { label: text.revenue, value: data.income, note: data.incomeChange },
          { label: text.interest, value: data.interest, note: data.interestChange },
        ]}
      />
    </ShareCanvas>
  )
}
