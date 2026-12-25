import type { ReactElement } from 'react'
import type { DrawingAssets, ShareImageLocale } from '../types'
import { AXIS, Brand, CARD_HEIGHT, CARD_WIDTH, fitted, FOOT, Frame, GROUNDS, Line, Lines, MEASURE, Source, type Fitted } from './kit/kit'
import { barOf, BarShapes, BarWords, type Bar, type Whole } from './kit/share-bar'
import { stated, StatedWords, type Statement } from './kit/statement'
import { Country } from './section-signs'

/**
 * The national budget card's words and numbers, finished (`adapters/national-budget.ts`). It answers one question: of 100 lei of
 * public money, how many go on what? Only without its lines does it say the year's total.
 */
export type NationalBudgetShareData = Statement & {
  /** Every read answered: only then is the card kept. */
  readonly complete: boolean
  /** The spending in lei of every 100, and the words above it; null when the lines are not known. */
  readonly hundred: { readonly line: string; readonly whole: Whole } | null
}

/** The bar is the figure here: it takes the height a figure has on other cards. */
const LOOK = { number: { max: 150, low: 140, min: 80 }, name: { max: 36, min: 28, long: 28 }, rest: 90, left: 16, third: 10 } as const
const Y = { who: 30, name: 66, line: 176 } as const
/** The bar's top under a line of one row and of two. */
const TOP = { one: 262, two: 300 } as const

function HundredCard({ data, line, bar, locale, assets }: { readonly data: NationalBudgetShareData; readonly line: Fitted; readonly bar: Bar; readonly locale: ShareImageLocale; readonly assets: DrawingAssets }): ReactElement {
  const name = fitted({ text: data.name, weight: 900, width: MEASURE, lines: 1, max: 84, min: 44 })
  return (
    <Frame
      ground="money"
      picture={
        <g>
          <path d={`M0 ${FOOT}H${CARD_WIDTH}V${CARD_HEIGHT}H0Z`} fill={GROUNDS.map.to} />
          <BarShapes bar={bar} />
        </g>
      }
    >
      {data.who ? <Line x={AXIS} y={Y.who} size={34}>{data.who}</Line> : null}
      <Lines x={AXIS - name.size * 0.05} y={Y.name} text={name} weight={900} />
      <Lines x={AXIS} y={Y.line} text={line} />
      <BarWords bar={bar} />
      <Brand logo={assets.logo} />
      <Source locale={locale} name={data.source} />
    </Frame>
  )
}

export function renderNationalBudgetShare({ data, locale, assets }: { readonly data: NationalBudgetShareData; readonly locale: ShareImageLocale; readonly assets: DrawingAssets }): ReactElement {
  if (data.hundred) {
    const line = fitted({ text: data.hundred.line, weight: 700, width: MEASURE, lines: 2, max: 44, min: 34 })
    // The words above it say „of 100 lei": the numbers stand by themselves.
    const bar = barOf(data.hundred.whole, { unit: '', look: { ...LOOK, top: line.lines.length > 1 ? TOP.two : TOP.one } })
    if (bar) return <HundredCard data={data} line={line} bar={bar} locale={locale} assets={assets} />
  }
  return (
    <Frame ground="money" picture={<Country />}>
      <StatedWords stated={stated(data, false)} />
      <Brand logo={assets.logo} />
      <Source locale={locale} name={data.source} />
    </Frame>
  )
}
