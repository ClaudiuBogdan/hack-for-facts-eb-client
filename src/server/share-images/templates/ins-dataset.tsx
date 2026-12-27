import type { ReactElement } from 'react'
import type { DrawingAssets, ShareImageLocale } from '../types'
import { AXIS, Brand, Figure, figureSet, fitted, FOOT, Frame, Line, Lines, MEASURE, Source, underFigure, type Fitted } from './kit/kit'
import { SeriesShapes, seriesOf, SeriesWords, type Period } from './kit/series'

/** What the card of an INS set says, in finished words and numbers (`adapters/ins-set-card.ts`). */
export type InsSetCard = {
  readonly source: string
  /** The place, and the part of the set the address names. */
  readonly who: string
  readonly title: string
  readonly figure: string
  readonly unit: string
  /** „în 2025", and what it was before: „față de 148.916 în 2024". */
  readonly when: string
  readonly against: string | null
  readonly notes: readonly string[]
  /** One column a period up to the figure's own; none where there is nothing to compare: then no drawing, for a sign of bars would be read as one. */
  readonly columns: readonly Period[]
  /** What the first of them was. */
  readonly first: string | null
}
/** `current`: the image address named the set's present source update (`v`); an older one is drawn but not kept. */
export type InsDatasetShareData = { readonly card: InsSetCard; readonly current: boolean }

const WHO = { max: 34, min: 26 } as const
/** A title in two lines while they stay large, else in three or four. A set whose title takes more has the section's card. */
export function titleOf(text: string): Fitted {
  const sets = [{ lines: 2, max: 60, min: 44 }, { lines: 3, max: 44, min: 36 }, { lines: 4, max: 36, min: 30 }].map((set) => fitted({ text, weight: 800, width: MEASURE, ...set }))
  return sets.find(({ lines }) => lines.join(' ') === text) ?? sets[sets.length - 1]!
}
/** Whether the card holds every word of the title and of the part of the set: neither is ever cut. */
export const holdsWhole = ({ who, title }: Pick<InsSetCard, 'who' | 'title'>): boolean =>
  titleOf(title).lines.join(' ') === title && fitted({ text: who, weight: 700, width: MEASURE, lines: 1, ...WHO }).lines[0] === who

export function renderInsDatasetShare({ data, locale, assets }: { readonly data: InsDatasetShareData; readonly locale: ShareImageLocale; readonly assets: DrawingAssets }): ReactElement {
  const { who, figure, unit, when, against, notes, columns, first } = data.card
  const title = titleOf(data.card.title)
  // Without a drawing the figure is one.
  const amount = figureSet({ figure, unit, max: first === null ? 210 : 118 })
  const inOne = (text: string, min: number) => fitted({ text, weight: 700, width: MEASURE, lines: 1, max: 34, min })
  // „în 2025, față de 148.916 în 2024" in one line, else what it was before in a line of its own.
  const whole = against ? `${when}, ${against}` : when
  const one = inOne(whole, 29)
  const lines = one.lines[0] === whole ? [one] : [inOne(when, 29), inOne(against!, 28)]
  const reach = 70 + title.lines.length * title.size * 1.12 + 4 + underFigure(amount.size, lines[0]!.size) + lines.length * 38 + notes.length * 32
  // The words alone stand in the middle of the height the drawing would share.
  const down = first === null ? Math.max(0, (FOOT - 28 - reach) / 2) : 0
  const y = { who: 28 + down, title: 70 + down }
  const under = y.title + title.lines.length * title.size * 1.12 + 4
  const beneath = under + underFigure(amount.size, lines[0]!.size)
  const noted = beneath + lines.length * 38
  const end = noted + notes.length * 32
  const series = first === null ? null : seriesOf({ periods: columns, first, top: end + 18 })
  return (
    <Frame ground="statistics" picture={series ? <SeriesShapes series={series} /> : null}>
      <Lines x={AXIS} y={y.who} text={fitted({ text: who, weight: 700, width: MEASURE, lines: 1, ...WHO })} />
      <Lines x={AXIS} y={y.title} text={title} weight={800} />
      <Figure x={AXIS} y={under} figure={figure} unit={unit} size={amount.size} />
      {lines.map((line, index) => (
        <Lines key={index} x={AXIS} y={beneath + index * 38} text={line} />
      ))}
      {notes.map((note, index) => (
        <Line key={note} x={AXIS} y={noted + index * 32} size={28} weight={600} soft>
          {note}
        </Line>
      ))}
      {series ? <SeriesWords series={series} /> : null}
      <Brand logo={assets.logo} />
      <Source locale={locale} name={data.card.source} />
    </Frame>
  )
}
