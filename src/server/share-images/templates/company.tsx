// Share image for /companies/$cui. Shows only what the company page shows: the latest filed year's turnover with
// its history, net result, staff, and public contracts won. Legal persons only: the loader returns null (static
// image) for anything the company page treats as a natural person, masks, or closes (isCompanyProfileOpen).
import type { ReactElement } from 'react'
import { Bars, contentWidth, Figures, Headline, ShareCanvas, Spacer, Title, type BarPoint, type Figure, type ShareImageLocale } from './parts'
import type { ShareTheme } from './theme'

export type CompanyShareData = {
  readonly name: string
  /** In the request's language, as the page writes it: "Societate pe acțiuni · Sectorul 1, București". */
  readonly descriptor: string
  readonly year: number
  readonly publisher: string
  readonly turnover: string | null
  readonly turnoverSeries: readonly BarPoint[]
  readonly netResult: { readonly value: string; readonly loss: boolean } | null
  readonly employees: string | null
  readonly publicContracts: { readonly total: string; readonly count: string } | null
}

const TEXT = {
  ro: {
    section: 'Firme',
    turnover: (year: number) => `cifra de afaceri în ${year}`,
    series: 'Cifra de afaceri, an de an',
    profit: 'Profit net',
    loss: 'Pierdere netă',
    employees: 'Salariați',
    contracts: 'Contracte publice',
    contractsNote: (count: string) => `${count} câștigate în SEAP`,
  },
  en: {
    section: 'Companies',
    turnover: (year: number) => `turnover in ${year}`,
    series: 'Turnover, by year',
    profit: 'Net profit',
    loss: 'Net loss',
    employees: 'Employees',
    contracts: 'Public contracts',
    contractsNote: (count: string) => `${count} won in SEAP`,
  },
} as const

export function renderCompanyShare({ data, locale, theme, logo }: { readonly data: CompanyShareData; readonly locale: ShareImageLocale; readonly theme: ShareTheme; readonly logo: string }): ReactElement {
  const text = TEXT[locale]
  const figures: Figure[] = []
  if (data.netResult) figures.push({ label: data.netResult.loss ? text.loss : text.profit, value: data.netResult.value })
  if (data.employees) figures.push({ label: text.employees, value: data.employees })
  if (data.publicContracts) figures.push({ label: text.contracts, value: data.publicContracts.total, note: text.contractsNote(data.publicContracts.count) })
  const chartWidth = Math.round(contentWidth() * 0.36)
  return (
    <ShareCanvas chrome={{ theme, logo, section: text.section, period: String(data.year), source: data.publisher }}>
      <Title theme={theme} title={data.name} subtitle={data.descriptor} />
      <Spacer />
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end' }}>
        {data.turnover ? <Headline theme={theme} size={124} width={contentWidth() - chartWidth - 30} figure={{ value: data.turnover, label: text.turnover(data.year) }} /> : <div style={{ display: 'flex' }} />}
        {data.turnoverSeries.length > 2 ? <Bars theme={theme} points={data.turnoverSeries} width={chartWidth} height={236} caption={text.series} /> : null}
      </div>
      <Spacer />
      {figures.length > 0 ? <Figures theme={theme} figures={figures} /> : null}
    </ShareCanvas>
  )
}
