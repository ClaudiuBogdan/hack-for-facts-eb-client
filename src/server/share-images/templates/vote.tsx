import type { ReactElement } from 'react'
import type { DrawingAssets, ShareImageLocale } from '../types'
import { AXIS, Brand, CARD_HEIGHT, CARD_WIDTH, Figure, figureSet, fitted, FOOT, Frame, Lines, MEASURE, px, Source, type Fitted } from './kit/kit'
import { firstWhole } from './kit/words'

/** The vote card's words and numbers, finished (`adapters/vote.ts`). */
export type VoteShareModel = {
  readonly source: string
  /** The other chamber's site, where only its record says what the vote decided. */
  readonly otherSource?: string
  /** What vote it is, in which chamber and on what day; `shortWho` with a short month. */
  readonly who: string
  readonly shortWho: string
  /** What was voted on, in several lengths, the fullest first (`billSubjects`): the card takes the first that fits. */
  readonly subjects: readonly string[]
  /** What the vote decided, where the page states it; else the count speaks. */
  readonly outcome: string | null
  /** The hall, from left to right; those who abstained and those who did not vote only where there are any. */
  readonly parts: readonly VotePart[]
}
export type VotePart = { readonly id: 'for' | 'abstained' | 'absent' | 'against'; readonly count: number; readonly label: string }

/** For, neither and against are three tones of one colour: no outcome is a good or a bad one. */
const FILL = { for: '#8f73ff', abstained: '#4a28bd', absent: '#4a28bd', against: '#2f1390', strip: '#210b6e' } as const
/** The bar under an outcome, and where the count is the figure; `thin`: its top where the counts stand above it. */
const LOOK = { under: { top: 414, number: 84, line: 30 }, figure: { top: 330, number: 132, line: 34 } } as const
const THIN = 492
const PAD = 20
/** The right edge of the centre square some apps crop to. */
const SQUARE_END = 912
/** The least size of a figure: from it on the word beside it has 28 px. */
const SMALLEST = 78
/** Where digits begin in their line, as a share of its size. */
const DIGITS = 0.187
/** The counts in words: those against beside those for. */
const SAID: readonly VotePart['id'][] = ['for', 'against', 'abstained', 'absent']

type Block = VotePart & { readonly from: number; readonly to: number }
/** Each part as wide as its share of the hall. */
function blocksOf(parts: readonly VotePart[]): readonly Block[] {
  const all = parts.reduce((sum, { count }) => sum + count, 0)
  return parts.reduce<Block[]>((set, part) => {
    const from = set[set.length - 1]?.to ?? 0
    return [...set, { ...part, from, to: from + (part.count / all) * CARD_WIDTH }]
  }, [])
}

type Counts = { readonly x: number; readonly y: number; readonly size: number; readonly side: VotePart | null; readonly words: Fitted }
/** All counts but the one that stands as a figure, in words; a count and its word stay on one line. Nobody is worth a word only where nobody else is left. */
const inWords = (blocks: readonly Block[], side: Block | null) => {
  const others = SAID.flatMap((id) => blocks.filter((block) => block.id === id && block !== side))
  const some = others.filter(({ count }) => count > 0)
  return (some.length > 0 ? some : others)
    .map(({ count, label }) => `${count} ${label}`.replace(/ /gu, '\u00a0'))
    .join(', ')
}

const largerSide = (blocks: readonly Block[]) => blocks.filter(({ id }) => id === 'for' || id === 'against').reduce((most, block) => (block.count > most.count ? block : most))

/** The digits of a figure and the lines under them, from their top to their last tail, in the middle of their room. */
const middle = (top: number, foot: number, size: number, words: Fitted) => {
  const tall = size * (1.12 - DIGITS) + words.size * (1.12 * words.lines.length - 0.1)
  return top + (foot - top - tall) / 2 - size * DIGITS
}

/** The larger side as a figure on its own part, the other counts under it, all in the centre square; null when the part cannot hold them. */
function onPart(blocks: readonly Block[], { top, number, line }: (typeof LOOK)[keyof typeof LOOK]): Counts | null {
  const side = largerSide(blocks)
  const x = Math.max(AXIS, side.from + PAD)
  const width = Math.min(SQUARE_END, side.to - PAD) - x
  if (width < 100) return null
  const text = inWords(blocks, side)
  const words = fitted({ text, weight: 700, width, lines: 1, max: line, min: 28 })
  const { size } = figureSet({ figure: String(side.count), unit: side.label, max: number, width })
  return words.lines[0] === text && size >= SMALLEST ? { x, y: middle(top, FOOT, size, words), size, side, words } : null
}

/** Else above a thinner bar: under an outcome in words alone, else with the larger side as the figure. */
function abovePart(blocks: readonly Block[], top: number, isFigure: boolean): Counts {
  const side = isFigure ? largerSide(blocks) : null
  const words = fitted({ text: inWords(blocks, side), weight: 700, width: MEASURE, lines: 2, max: 32, min: 28 })
  const size = side ? figureSet({ figure: String(side.count), unit: side.label, max: 84 }).size : 0
  return { x: AXIS, y: middle(top, THIN - 14, size, words), size, side, words }
}

export function renderVoteShare({ data, locale, assets }: { readonly data: VoteShareModel; readonly locale: ShareImageLocale; readonly assets: DrawingAssets }): ReactElement {
  const look = data.outcome ? LOOK.under : LOOK.figure
  const blocks = blocksOf(data.parts)
  const on = onPart(blocks, look)
  const { x, y: at, size, side, words } = on ?? abovePart(blocks, look.top, !data.outcome)
  const top = on ? look.top : THIN
  const who = firstWhole([data.who, data.shortWho], { weight: 700, width: MEASURE, lines: 1, max: 32, min: 28 })
  // Under an outcome a subject has three lines; one that needs a fourth has the same height in smaller type.
  const subjectIn = (lines: number, max: number) => firstWhole(data.subjects, { weight: 800, width: MEASURE, lines, max, min: 34 })
  const large = subjectIn(data.outcome ? 3 : 4, 46)
  const subject = data.outcome && large.lines.join(' ') !== data.subjects[0] ? subjectIn(4, 40) : large
  const y = { who: 30, subject: 76 }
  const under = y.subject + subject.lines.length * subject.size * 1.12
  const outcome = data.outcome ? fitted({ text: data.outcome, weight: 900, width: MEASURE, lines: 1, max: 124, min: 60 }) : null
  return (
    <Frame
      ground="parliament"
      picture={
        <g>
          {blocks.map(({ id, from, to }) => (
            <path key={id} fill={FILL[id]} d={`M${px(from)} ${top}H${px(to)}V${FOOT}H${px(from)}Z`} />
          ))}
          <path fill={FILL.strip} d={`M0 ${FOOT}H${CARD_WIDTH}V${CARD_HEIGHT}H0Z`} />
        </g>
      }
    >
      <Lines x={AXIS} y={y.who} text={who} />
      <Lines x={AXIS} y={y.subject} text={subject} weight={800} />
      {outcome ? <Lines x={AXIS - outcome.size * 0.05} y={under + (look.top - under - outcome.size * 1.1) / 2} text={outcome} weight={900} /> : null}
      {side ? <Figure x={x} y={at} figure={String(side.count)} unit={side.label} size={size} /> : null}
      <Lines x={x} y={at + size * 1.12} text={words} />
      <Brand logo={assets.logo} />
      <Source locale={locale} name={data.source} other={data.otherSource} />
    </Frame>
  )
}
