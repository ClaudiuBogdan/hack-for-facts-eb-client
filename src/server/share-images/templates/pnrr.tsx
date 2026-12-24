import type { ReactElement } from 'react'
import type { DrawingAssets, ShareImageLocale } from '../types'
import { AXIS, BASE, Brand, CARD_HEIGHT, CARD_WIDTH, clearBefore, Figure, figureSet, FOOT, Frame, GROUNDS, Line, measure, MEASURE, MONEY_STEPS, px, RIGHT, Source, underFigure } from './kit/kit'
import { BAR } from './kit/share-bar'
import { stated, StatedWords, type Statement } from './kit/statement'
import { Country } from './section-signs'

/**
 * The PNRR card's words and numbers, finished (`adapters/pnrr.ts`). It answers one question: how much of the plan's money has come?
 * The page's own total is the figure; what Romania has received fills its part of the bar.
 */
export type PnrrShareModel = Statement & {
  /** What has been received of the figure: its share of it, from 0 to 1; null when the page does not know it. */
  readonly received: { readonly share: number; readonly figure: string; readonly unit: string; readonly line: string } | null
  /** What has not: in words, and as a number where that is the difference of the two shown; null when nothing is missing, or not known. */
  readonly missing: { readonly figure: string | null; readonly line: string } | null
}

const WORDS = { figure: 78, line: 30, gap: 16 } as const
/** The figures stand over their lines, all on one line. */
const LINE_AT = BAR.top + 97
const FIGURE_AT = LINE_AT - underFigure(WORDS.figure, WORDS.line)

export function renderPnrrShare({ data, locale, assets }: { readonly data: PnrrShareModel; readonly locale: ShareImageLocale; readonly assets: DrawingAssets }): ReactElement {
  const { received, missing } = data
  const filled = (received?.share ?? 0) * CARD_WIDTH
  const wide = received ? Math.max(figureSet({ ...received, max: WORDS.figure }).wide, measure(received.line, WORDS.line, 700)) : 0
  // After the end of the filled part when they do not fit into it, but never past the words above: a square crop would cut the number.
  const after = Math.max(AXIS, filled + WORDS.gap)
  const x = AXIS + wide + WORDS.gap <= filled || after + wide > AXIS + MEASURE ? AXIS : after
  // At the right margin, quiet, as the rest is on other bars; only where it is clear of the received and of a square crop.
  const rest = missing ? Math.max(missing.figure ? measure(missing.figure, BAR.rest, 900) : 0, measure(missing.line, WORDS.line, 700)) : 0
  const named = missing && rest <= clearBefore(Math.max(filled, x + wide) + WORDS.gap, RIGHT)
  return (
    <Frame
      ground="money"
      picture={
        <g>
          <Country barred={received !== null} />
          {received ? (
            <>
              <path d={`M0 ${FOOT}H${CARD_WIDTH}V${CARD_HEIGHT}H0Z`} fill={GROUNDS.map.to} />
              <path d={`M0 ${BAR.top}H${CARD_WIDTH}V${FOOT}H0Z`} fill={GROUNDS.money.to} />
              <path d={`M0 ${BAR.top}H${px(filled)}V${FOOT}H0Z`} fill={MONEY_STEPS[0]} />
            </>
          ) : null}
        </g>
      }
    >
      <StatedWords stated={stated(data, received !== null)} />
      {received ? (
        <>
          <Figure x={x} y={FIGURE_AT} figure={received.figure} unit={received.unit} size={WORDS.figure} />
          <Line x={x} y={LINE_AT} size={WORDS.line}>
            {received.line}
          </Line>
          {named && missing.figure ? (
            <Line x={RIGHT} y={FIGURE_AT + (WORDS.figure - BAR.rest) * BASE} size={BAR.rest} weight={900} right soft>
              {missing.figure}
            </Line>
          ) : null}
          {named ? (
            <Line x={RIGHT} y={LINE_AT} size={WORDS.line} right soft>
              {missing.line}
            </Line>
          ) : null}
        </>
      ) : null}
      <Brand logo={assets.logo} />
      <Source locale={locale} name={data.source} />
    </Frame>
  )
}
