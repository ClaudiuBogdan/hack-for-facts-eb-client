// The common detail-page share image: who (title, subtitle), one large figure with its meaning, an optional
// year-by-year column chart or short ranked list, and up to three supporting figures. Companies, public enterprises, buyers, city halls
// and INS datasets differ only in the data their adapters put here.
import type { ReactElement } from 'react'
import { Bars, contentWidth, drawable, Figures, Headline, Ranked, ShareCanvas, Spacer, SQUARE_SAFE_WIDTH, Title, type BarPoint, type Figure, type RankItem } from './parts'
import type { ShareTheme } from './theme'

export type ProfileShareModel = {
  readonly section: string
  readonly period: string
  readonly source: string
  readonly title: string
  readonly subtitle?: string
  readonly headline: Figure
  readonly series?: { readonly caption: string; readonly points: readonly BarPoint[] }
  /** A short ranked list from the page (its top three), drawn where a series would be; a drawable series comes first. */
  readonly ranking?: { readonly caption: string; readonly items: readonly RankItem[] }
  readonly figures: readonly Figure[]
}

export function renderProfileShare({ model, theme, logo }: { readonly model: ProfileShareModel; readonly theme: ShareTheme; readonly logo: string }): ReactElement {
  const width = contentWidth()
  const series = model.series && drawable(model.series.points) ? model.series : null
  const ranking = !series && model.ranking && model.ranking.items.length > 0 ? model.ranking : null
  const chartWidth = series ? Math.round(width * 0.36) : ranking ? Math.round(width * 0.4) : 0
  const headlineWidth = Math.min(chartWidth ? width - chartWidth - 30 : width, SQUARE_SAFE_WIDTH)
  return (
    <ShareCanvas chrome={{ theme, logo, section: model.section, period: model.period, source: model.source }}>
      <Title theme={theme} title={model.title} subtitle={model.subtitle} />
      <Spacer />
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end' }}>
        <Headline theme={theme} size={124} width={headlineWidth} figure={model.headline} />
        {series ? <Bars theme={theme} points={series.points} width={chartWidth} height={236} caption={series.caption} /> : null}
        {ranking ? <Ranked theme={theme} caption={ranking.caption} items={ranking.items} width={chartWidth} /> : null}
      </div>
      <Spacer />
      {model.figures.length > 0 ? <Figures theme={theme} figures={model.figures} /> : null}
    </ShareCanvas>
  )
}
