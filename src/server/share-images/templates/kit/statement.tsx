import type { ReactElement, ReactNode } from 'react'
import type { DrawingAssets, ShareImageLocale } from '../../types'
import { ColumnShapes, ColumnWords, placed, type Column } from './columns'
import { AXIS, Brand, Figure, figureSet, fitted, Frame, hasRoof, Line, Lines, measure, MEASURE, Source, underFigure, type Fitted, type GroundName } from './kit'

/** What a card says, in finished words and numbers: whose figures they are, the name, the amount, and what the amount is. */
export type Statement = {
  readonly source: string
  /** Whoever else publishes a figure of the drawing. */
  readonly otherSource?: string
  /** Above the name: whose money or whose figures („Primăria comunei · județul Vrancea"). */
  readonly who?: string
  /** The same in fewer words, for a place with a long name. */
  readonly shortWho?: string
  readonly name: string
  /** The amount and, smaller, its unit; null when there is none. */
  readonly figure: string | null
  readonly unit: string
  /** What the amount is, or that there is none; `shortLine` says the same where that is too long. */
  readonly line: string
  readonly shortLine?: string
  /** A second line that says as much as the first, in its size: what an enterprise was left with. */
  readonly second?: string
  /** Under it, smaller, a line each: what part of the money it is, the prices it is in. */
  readonly notes?: readonly string[]
}

/** What the figure is, in one line, in its short form if the full one were small, with the second line under it; where there is no figure, that is what the card says, larger. */
function lineOf({ figure, line, shortLine, second }: Statement): Fitted {
  if (!figure) return fitted({ text: line, weight: 700, width: 540, lines: 2, max: 40, min: 30 })
  const inOne = (text: string, min: number) => fitted({ text, weight: 700, width: MEASURE, lines: 1, max: 36, min })
  if (second) {
    const both = [inOne(line, 28), inOne(second, 28)]
    return { size: Math.min(...both.map(({ size }) => size)), lines: both.flatMap(({ lines }) => lines) }
  }
  const full = inOne(line, 32)
  return shortLine && full.lines.join(' ') !== line ? inOne(shortLine, 28) : inOne(line, 28)
}
const NOTE = 28
const NOTE_LEAD = 1.12
function Notes({ notes, y }: { readonly notes: readonly string[]; readonly y: number }): ReactElement {
  return (
    <>
      {notes.map((note, index) => (
        <Line key={note} x={AXIS} y={y + index * NOTE * NOTE_LEAD} size={NOTE} soft>
          {note}
        </Line>
      ))}
    </>
  )
}
function whoOf(who: string, shortWho?: string): Fitted {
  const inOne = (text: string, min: number) => fitted({ text, weight: 700, width: MEASURE, lines: 1, max: 34, min })
  const full = shortWho ? inOne(who, 28) : null
  return full && full.lines[0] === who ? full : inOne(shortWho ?? who, 26)
}

/** How much lower a name stands whose capital has a roof. */
const ROOF = 9
/** The longest name and figure that leave a drawing at the right its room. */
const WORDS = 600

/** A short name as the largest words, then the amount: measured, so that a drawing beside them knows how far they reach. */
export type Stated = { readonly statement: Statement; readonly barred: boolean; readonly name: Fitted; readonly amount: { readonly size: number; readonly wide: number }; readonly reach: number }
/** Over a bar the words stand closer, and a second line under the figure takes its room from it. */
const largestOf = (barred: boolean, noted: boolean) => (barred ? { name: 94, figure: noted ? 120 : 132 } : { name: 104, figure: 146 })

/** `barred`: a bar stands at the card's foot, and the words closer to the top. */
export function stated(statement: Statement, barred: boolean): Stated {
  const { figure, unit } = statement
  const largest = largestOf(barred, (statement.notes?.length ?? 0) > 0)
  const name = fitted({ text: statement.name, weight: 900, width: WORDS, lines: 1, max: largest.name, min: 44 })
  const amount = figure ? figureSet({ figure, unit, max: largest.figure, width: WORDS }) : { size: 0, wide: 0 }
  return { statement, barred, name, amount, reach: AXIS + Math.max(measure(name.lines[0]!, name.size, 900), amount.wide) }
}

export function StatedWords({ stated: { statement, barred, name, amount } }: { readonly stated: Stated }): ReactElement {
  const { figure, unit, who, shortWho, notes = [] } = statement
  const noted = notes.length > 0
  const largest = largestOf(barred, noted)
  const y = barred ? { who: 30, name: 66, line: noted ? 312 : 332 } : { who: 62, name: 98, line: figure ? 402 : 232 }
  const line = lineOf(statement)
  return (
    <>
      {who ? <Lines x={AXIS} y={y.who} text={whoOf(who, shortWho)} /> : null}
      {/* A long name is smaller: it keeps to the middle of the room a short one fills. */}
      <Lines x={AXIS - name.size * 0.05} y={y.name + (largest.name - name.size) * 0.5 + (hasRoof(name.lines[0]!) ? ROOF : 0)} text={name} weight={900} />
      {/* A long figure is smaller, too: it keeps its distance from the line under it. */}
      {figure ? <Figure x={AXIS} y={y.line - underFigure(amount.size, line.size)} figure={figure} unit={unit} size={amount.size} /> : null}
      <Lines x={AXIS} y={y.line} text={line} />
      <Notes notes={notes} y={y.line + line.size * (1.2 + (line.lines.length - 1) * 1.12)} />
    </>
  )
}

/** A long name in two lines while they stay large, else in three; a longer one is cut at a word. */
function longName(text: string): Fitted {
  const set = { text, weight: 800, width: MEASURE } as const
  const two = fitted({ ...set, lines: 2, max: 60, min: 44 })
  return two.lines.join(' ') === text ? two : fitted({ ...set, lines: 3, max: 44, min: 34 })
}

/** One subject with a name of any length, its amount and the periods before it; `sign` stands where there is nothing to compare. */
export function ColumnsCard({ ground, sign, statement, columns, locale, assets }: {
  readonly ground: GroundName
  readonly sign: ReactNode
  readonly statement: Statement
  readonly columns: readonly Column[]
  readonly locale: ShareImageLocale
  readonly assets: DrawingAssets
}): ReactElement {
  const { figure, unit, who, shortWho, notes = [] } = statement
  const name = longName(statement.name)
  const amount = figure ? figureSet({ figure, unit, max: 97 }) : null
  const line = lineOf(statement)
  // One under the other, each under what stands above it.
  const y = { who: 28, name: who ? 70 : 38 }
  const under = y.name + name.lines.length * name.size * 1.12 + (amount ? 6 : 16)
  const beneath = under + (amount ? underFigure(amount.size, line.size) : 0)
  const noted = beneath + line.lines.length * line.size * 1.12
  const set = placed(columns, noted + notes.length * NOTE * NOTE_LEAD + 16)
  return (
    <Frame ground={ground} picture={set.length > 0 ? <ColumnShapes columns={set} ground={ground} /> : sign}>
      {who ? <Lines x={AXIS} y={y.who} text={whoOf(who, shortWho)} /> : null}
      <Lines x={AXIS} y={y.name} text={name} weight={800} />
      {figure && amount ? <Figure x={AXIS} y={under} figure={figure} unit={unit} size={amount.size} /> : null}
      <Lines x={AXIS} y={beneath} text={line} />
      <Notes notes={notes} y={noted} />
      <ColumnWords columns={set} />
      <Brand logo={assets.logo} />
      {figure || set.length > 0 ? <Source locale={locale} name={statement.source} other={statement.otherSource} /> : null}
    </Frame>
  )
}
