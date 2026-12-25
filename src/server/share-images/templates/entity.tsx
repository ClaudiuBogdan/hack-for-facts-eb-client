import type { ReactElement } from 'react'
import type { DrawingAssets, ShareImageLocale } from '../types'
import type { Column } from './kit/columns'
import { Brand, CARD_HEIGHT, CARD_WIDTH, FOOT, Frame, GROUNDS, Source } from './kit/kit'
import { placeOnMap, type PlaceKey } from './kit/places'
import { BAR, barOf, BarShapes, BarWords, type Whole } from './kit/share-bar'
import { ColumnsCard, stated, StatedWords, type Statement } from './kit/statement'
import { BOX, institutionsSign } from './section-signs'

/** The institution card's words and numbers, finished (`adapters/entity.ts`). */
export type EntityShareModel = Statement & {
  /** False when it was made without a part that could not be read: such a card is not kept. */
  readonly complete: boolean
  /** The place the institution governs; an institution that only stands in one has none. */
  readonly place?: PlaceKey
  /** What a place's money went to; null when there is nothing true or useful to say. */
  readonly bar: Whole | null
  /** An institution's spending by period, the card's own last; empty when there is nothing to compare. */
  readonly columns: readonly Column[]
}

/** Where the lit place stands: right of the words, as far as they reach. */
const SLOT = { x0: 900, x1: 1160, y0: 44 } as const
const NEXT_TO_WORDS = 24
/** The land around the place, and what lies abroad: little darker, for the words stand on both. */
const LAND = { fill: '#304bea', abroad: '#2a42d2' } as const
/** The borders within it: clear around the place, half as strong behind the words, and between the two from `from` to `to`. */
const BORDER = { quiet: '#2840d0', clear: '#1f34b6', from: 640, to: 900 } as const
/** The brand's strip under a drawing that stands on it. */
const STRIP = `M0 ${FOOT}H${CARD_WIDTH}V${CARD_HEIGHT}H0Z`
const ALL = `M0 0H${CARD_WIDTH}V${CARD_HEIGHT}H0Z`

/** A place: lit among its neighbours, what it spent and what on. */
function PlaceCard({ model, place, locale, assets }: { readonly model: EntityShareModel; readonly place: PlaceKey; readonly locale: ShareImageLocale; readonly assets: DrawingAssets }): ReactElement {
  // Two lines under the amount need the room of the bar, and say more: that the amount is a part.
  const bar = model.bar && model.figure && (model.notes?.length ?? 0) < 2 ? barOf(model.bar) : null
  const words = stated(model, bar !== null)
  const land = placeOnMap(assets.places, place, { ...SLOT, x0: Math.max(SLOT.x0, words.reach + NEXT_TO_WORDS), y1: BAR.top - 26 })
  return (
    <Frame
      ground="money"
      picture={
        <g>
          {land ? <path d={ALL} fill={LAND.abroad} /> : null}
          {land ? (
            <defs>
              <linearGradient id="border" x1={BORDER.from} x2={BORDER.to} y1="0" y2="0" gradientUnits="userSpaceOnUse">
                <stop offset="0" stopColor={BORDER.quiet} />
                <stop offset="1" stopColor={BORDER.clear} />
              </linearGradient>
            </defs>
          ) : null}
          {land ? <path d={land.around} fill={LAND.fill} stroke="url(#border)" strokeWidth={2.5} strokeLinejoin="round" shapeRendering="crispEdges" /> : null}
          {land ? <path d={land.home} fill="#ffffff" stroke="#ffffff" strokeWidth={1.5} strokeLinejoin="round" /> : null}
          {bar ? <path d={STRIP} fill={GROUNDS.map.to} /> : null}
          {bar ? <BarShapes bar={bar} /> : null}
        </g>
      }
    >
      <StatedWords stated={words} />
      {bar ? <BarWords bar={bar} /> : null}
      <Brand logo={assets.logo} />
      {model.figure ? <Source locale={locale} name={model.source} /> : null}
    </Frame>
  )
}

/** The sign of the public institutions, standing where columns would. */
const SIGN_UP = FOOT - (BOX.top + BOX.height)

export function renderEntityShare({ data, locale, assets }: { readonly data: EntityShareModel; readonly locale: ShareImageLocale; readonly assets: DrawingAssets }): ReactElement {
  if (data.place) return <PlaceCard model={data} place={data.place} locale={locale} assets={assets} />
  // Any other institution: where it is, its name, what it spent, and the periods before.
  const sign = <g transform={`translate(0 ${SIGN_UP})`}>{institutionsSign(GROUNDS.money.tone)}</g>
  return <ColumnsCard ground="money" sign={sign} statement={data} columns={data.columns} locale={locale} assets={assets} />
}
