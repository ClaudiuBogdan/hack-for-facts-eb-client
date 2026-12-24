import type { ReactElement } from 'react'
import type { DrawingAssets, ShareImageLocale } from '../types'
import { AXIS, Brand, CARD_HEIGHT, CARD_WIDTH, fitted, Frame, Line, Lines, MEASURE, Source, underFigure } from './kit/kit'
import { placeOnMap } from './kit/places'
import { stated, StatedWords } from './kit/statement'

type Count = { readonly figure: string; readonly unit: string; readonly when: string }
/** What the INS card of a place says, in finished words and numbers (`adapters/ins-place.ts`). */
export type InsPlaceCard = {
  /** What it is and its county: seven communes are called Fântânele. */
  readonly who: string
  readonly name: string
  /** Its shape is found by the code, never by the name. */
  readonly siruta: string
  readonly people: Count & { readonly note: string }
  /** The two smaller figures, each with its own time. */
  readonly others: readonly [Count, Count]
}
/** `complete`: false when the country's shapes could not be read; such a card is not kept. */
export type InsPlaceShareData = { readonly card: InsPlaceCard; readonly complete: boolean }

/** The light band at the foot, with the two smaller figures side by side, each `room` wide. */
const BAND = { top: 414, step: MEASURE / 2, room: MEASURE / 2 - 20 } as const
/** Where the place stands: right of the words, as far as they reach. */
const SLOT = { x0: 900, x1: 1160, y0: 44, y1: BAND.top - 26 } as const
const NEXT_TO_WORDS = 24
/** The place in the strong blue of INS's own columns; the land around it is little lighter than the ground, for words stand on both. */
const FILL = { place: '#1a3fb0', land: '#45c3f4', abroad: '#22aee8', band: '#d8f5ff' } as const
/** The borders: clear around the place, quiet behind the words. */
const BORDER = { quiet: '#38b9ee', clear: '#189fd8', from: 640, to: 900 } as const

export function renderInsPlaceShare({ data: { card }, locale, assets }: { readonly data: InsPlaceShareData; readonly locale: ShareImageLocale; readonly assets: DrawingAssets }): ReactElement {
  const { who, name, siruta, people, others } = card
  const words = stated({ source: 'INS', who, name, figure: people.figure, unit: people.unit, line: people.when, notes: [people.note] }, true)
  const land = placeOnMap(assets.places, { level: 'locality', code: siruta }, { ...SLOT, x0: Math.max(SLOT.x0, words.reach + NEXT_TO_WORDS) })
  // Both in the size that the longer one allows.
  const sizeOf = (texts: readonly string[], weight: 700 | 900, max: number, min: number) => Math.min(...texts.map((text) => fitted({ text, weight, width: BAND.room, lines: 1, max, min }).size))
  const [large, small] = [sizeOf(others.map(({ figure }) => figure), 900, 60, 44), sizeOf(others.flatMap(({ unit, when }) => [unit, when]), 700, 28, 24)]
  return (
    <Frame
      ground="statistics"
      picture={
        <g>
          {land ? (
            <g>
              <defs>
                <linearGradient id="border" x1={BORDER.from} x2={BORDER.to} y1="0" y2="0" gradientUnits="userSpaceOnUse">
                  <stop offset="0" stopColor={BORDER.quiet} />
                  <stop offset="1" stopColor={BORDER.clear} />
                </linearGradient>
              </defs>
              <path d={`M0 0H${CARD_WIDTH}V${CARD_HEIGHT}H0Z`} fill={FILL.abroad} />
              <path d={land.around} fill={FILL.land} stroke="url(#border)" strokeWidth={2.5} strokeLinejoin="round" shapeRendering="crispEdges" />
              <path d={land.home} fill={FILL.place} stroke={FILL.place} strokeWidth={1.5} strokeLinejoin="round" />
            </g>
          ) : null}
          <path d={`M0 ${BAND.top}H${CARD_WIDTH}V${CARD_HEIGHT}H0Z`} fill={FILL.band} />
        </g>
      }
    >
      <StatedWords stated={words} />
      {others.map(({ figure, when }, index) => (
        <Line key={when} x={AXIS + index * BAND.step} y={BAND.top + 2} size={large} weight={900}>
          {figure}
        </Line>
      ))}
      {others.map(({ unit, when }, index) => (
        <Lines key={when} x={AXIS + index * BAND.step} y={BAND.top + 2 + underFigure(large, small)} text={{ size: small, lines: [unit, when] }} />
      ))}
      <Brand logo={assets.logo} />
      <Source locale={locale} name="INS" />
    </Frame>
  )
}
