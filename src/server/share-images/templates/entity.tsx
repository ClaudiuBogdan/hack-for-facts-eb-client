// Share image for /entities/$cui and /primarie/$cui: one year's budget execution with its history, as the page shows it.
import type { ReactElement } from 'react'
import { Bars, contentWidth, Figures, Headline, ShareCanvas, Spacer, Title, type BarPoint, type ShareImageLocale } from './parts'
import type { ShareTheme } from './theme'

export type EntityShareData = {
  readonly name: string
  readonly subtitle: string
  readonly period: string
  readonly expenses: string
  readonly perResident: string | null
  readonly revenues: string
  readonly balance: string
  readonly topChapter: { readonly name: string; readonly amount: string } | null
  readonly expenseSeries: readonly BarPoint[]
}

const TEXT = {
  ro: {
    section: 'Bugete locale',
    source: 'Ministerul Finanțelor',
    spent: (period: string) => `cheltuieli în ${period}`,
    perResident: (value: string) => `${value} pe locuitor`,
    series: 'Cheltuieli, an de an',
    revenues: 'Venituri',
    balance: 'Venituri − cheltuieli',
    top: 'Cele mai mari cheltuieli',
  },
  en: {
    section: 'Local budgets',
    source: 'Ministry of Finance',
    spent: (period: string) => `spent in ${period}`,
    perResident: (value: string) => `${value} per resident`,
    series: 'Spending, by year',
    revenues: 'Revenue',
    balance: 'Revenue − spending',
    top: 'Largest spending',
  },
} as const

export function renderEntityShare({ data, locale, theme, logo }: { readonly data: EntityShareData; readonly locale: ShareImageLocale; readonly theme: ShareTheme; readonly logo: string }): ReactElement {
  const text = TEXT[locale]
  const chartWidth = Math.round(contentWidth() * 0.36)
  return (
    <ShareCanvas chrome={{ theme, logo, section: text.section, period: data.period, source: text.source }}>
      <Title theme={theme} title={data.name} subtitle={data.subtitle} />
      <Spacer />
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end' }}>
        <Headline theme={theme} size={124} width={contentWidth() - chartWidth - 30} figure={{ value: data.expenses, label: text.spent(data.period), note: data.perResident ? text.perResident(data.perResident) : undefined }} />
        <Bars theme={theme} points={data.expenseSeries} width={chartWidth} height={236} caption={text.series} />
      </div>
      <Spacer />
      <Figures
        theme={theme}
        figures={[
          { label: text.revenues, value: data.revenues },
          { label: text.balance, value: data.balance },
          ...(data.topChapter ? [{ label: text.top, value: data.topChapter.amount, note: data.topChapter.name }] : []),
        ]}
      />
    </ShareCanvas>
  )
}
