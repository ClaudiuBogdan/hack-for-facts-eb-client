import type { ReactElement } from 'react'
import type { DrawingAssets, ShareImageLocale } from '../types'
import { AXIS, Brand, CARD_HEIGHT, CARD_WIDTH, fitted, FOOT, Frame, Line, Lines, MEASURE, px, py, Source } from './kit/kit'
import { firstWhole } from './kit/words'

/** The bill card's words, finished (`adapters/bill.ts`). */
export type BillShareModel = {
  readonly source: string
  readonly otherSource?: string
  /** What kind of bill it is and its number. */
  readonly who: string
  /** What it is about, in several lengths, the fullest first (`billSubjects`): the card takes the first that fits. */
  readonly subjects: readonly string[]
  /** How far it has come, in two or three words, and more exactly where the source says more. */
  readonly status: string
  readonly line: string | null
  /** The way of every bill: the first chamber, the deciding one, a law. */
  readonly path: readonly BillStep[]
}
/**
 * `done`: adopted there; `refused`: rejected there; `here`: where the bill is now, or where it ended; `ahead`: not reached; `left` and `sent`: the
 * chamber that handed the bill on, and the one it was handed to.
 */
export type BillStep = { readonly name: string; readonly state: 'done' | 'refused' | 'here' | 'ahead' | 'left' | 'sent'; readonly words: string | null; /** The same in fewer words, where they do not fit. */ readonly short?: string }

/** Tones of one colour: a refusal is no worse a thing than an adoption. */
const FILL = { done: '#8f73ff', refused: '#4a28bd', here: '#4a28bd', sent: '#4a28bd', left: '#2f1390', ahead: '#2f1390', strip: '#210b6e', gap: '#210b6e' } as const
const TOP = 430
const TIP = 32
/** Where the words of a step stand: whole in or whole out of the centre square some apps crop to. */
const WORDS_AT = [20, 446, 932] as const
const ROOM = [262, 316, 224] as const

/** One step as an arrow that points at the next; the last one ends with the card. */
const arrow = (index: number, inset = 0) => {
  const width = CARD_WIDTH / 3
  const [from, to] = [index * width + (index ? 6 : 0) + inset, (index + 1) * width - inset]
  const [top, foot, middle] = [TOP + inset, FOOT - inset, (TOP + FOOT) / 2]
  const tail = index === 0 ? '' : `L${px(from + TIP)} ${py(middle)}`
  return index === 2
    ? `M${px(from)} ${py(top)}H${px(to)}V${py(foot)}H${px(from)}${tail}Z`
    : `M${px(from)} ${py(top)}H${px(to)}L${px(to + TIP)} ${py(middle)}L${px(to)} ${py(foot)}H${px(from)}${tail}Z`
}

export function renderBillShare({ data, locale, assets }: { readonly data: BillShareModel; readonly locale: ShareImageLocale; readonly assets: DrawingAssets }): ReactElement {
  const subject = firstWhole(data.subjects, { weight: 800, width: MEASURE, lines: 4, max: 44, min: 32 })
  const status = fitted({ text: data.status, weight: 900, width: MEASURE, lines: 1, max: 84, min: 48 })
  const y = { who: 28, subject: 72 }
  const under = y.subject + subject.lines.length * subject.size * 1.12
  const tall = status.size * 1.1 + (data.line ? 38 : 0)
  const at = under + (TOP - 8 - under - tall) / 2
  return (
    <Frame
      ground="parliament"
      picture={
        <g>
          <path fill={FILL.gap} d={`M0 ${TOP}H${CARD_WIDTH}V${CARD_HEIGHT}H0Z`} />
          {data.path.map(({ name, state }, index) => (
            <path key={name} fill={FILL[state]} d={arrow(index)} />
          ))}
          {data.path.map(({ name, state }, index) => (state === 'here' ? <path key={name} fill="none" stroke="#ffffff" strokeWidth={4} strokeDasharray="14 9" d={arrow(index, 3)} /> : null))}
        </g>
      }
    >
      <Line x={AXIS} y={y.who} size={32}>
        {data.who}
      </Line>
      <Lines x={AXIS} y={y.subject} text={subject} weight={800} />
      <Lines x={AXIS - status.size * 0.04} y={at} text={status} weight={900} />
      {data.line ? (
        <Lines x={AXIS} y={at + status.size * 1.12} text={fitted({ text: data.line, weight: 700, width: MEASURE, lines: 1, max: 32, min: 28 })} />
      ) : null}
      {data.path.flatMap(({ name, state, words, short }, index) => {
        const said = words ? firstWhole(short ? [words, short] : [words], { weight: 700, width: ROOM[index]!, lines: 1, max: 30, min: 28 }) : null
        const top = said ? TOP + 24 : TOP + 42
        return [
          <Line key={name} x={WORDS_AT[index]!} y={top} size={36} weight={800} soft={state === 'ahead'}>
            {name}
          </Line>,
          ...(said ? [<Line key={`${name} words`} x={WORDS_AT[index]!} y={top + 42} size={said.size} soft={state === 'ahead'}>{said.lines[0]!}</Line>] : []),
        ]
      })}
      <Brand logo={assets.logo} />
      <Source locale={locale} name={data.source} other={data.otherSource} />
    </Frame>
  )
}
