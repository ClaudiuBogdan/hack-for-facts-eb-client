import type { ReactElement } from 'react'
import { at, CARD_WIDTH, fitted, FOOT, Line, measure, MONEY_STEPS, px, py, roomFor, type GroundName } from './kit'

/**
 * One period: `value` null when there is none, `amount` what is written above it; `unfinished`, for one that is not over: its label with how
 * far it goes; `own` for the one the card's figure is of, where that is not the last.
 */
export type Column = { readonly label: string; readonly value: number | null; readonly amount: string; readonly unfinished?: string; readonly own?: boolean }

const GAP = 6
const PAD = { left: 20, right: 12 } as const
const LABEL = 28
const AMOUNT = { max: 36, min: 22 } as const
/** The room of a column's two lines of words above it, and the least width they want. */
const WORDS = 76
const ROOM = 160

type Placed = Column & { readonly x0: number; readonly x1: number; readonly top: number }

/** Columns from edge to edge, from zero at `FOOT`; the largest reaches up to where the words above it end at `top`. */
export function placed(columns: readonly Column[], top: number): readonly Placed[] {
  const most = Math.max(...columns.map(({ value }) => value ?? 0))
  const width = CARD_WIDTH / columns.length
  return columns.map((column, index) => ({
    ...column,
    x0: Math.round(index * width) + (index > 0 ? GAP / 2 : 0),
    x1: Math.round((index + 1) * width) - (index < columns.length - 1 ? GAP / 2 : 0),
    // An amount above zero is never drawn as nothing.
    top: FOOT - (column.value ? Math.max(3, Math.round((column.value / most) * (FOOT - top - WORDS))) : 0),
  }))
}

/** Lines at 45° across a column, `step` px apart, inside its frame. */
function hatch(column: Placed, step: number): string {
  const [x0, x1, top] = [column.x0 + 4, column.x1 - 4, column.top + 5]
  const lines: string[] = []
  for (let c = x0 - (FOOT - top) + step / 2; c < x1; c += step) {
    // From the foot at x = c up to the right: both ends are moved to the box's edges.
    const from = Math.max(c, x0)
    const to = Math.min(c + FOOT - top, x1)
    if (to > from) lines.push(`M${at(from, FOOT - (from - c))}L${at(to, FOOT - (to - c))}`)
  }
  return lines.join('')
}

/** The colours of the column the card's figure is of, and of the others. */
const STEPS: Partial<Record<GroundName, readonly [own: string, other: string]>> = { companies: ['#4aaae6', '#1f88cc'], enterprises: ['#45b3c8', '#1a90a8'] }

export function ColumnShapes({ columns, ground }: { readonly columns: readonly Placed[]; readonly ground: GroundName }): ReactElement {
  const [lit, other] = STEPS[ground] ?? MONEY_STEPS
  const own = columns.findIndex((column) => column.own)
  return (
    <g>
      {columns.map((column, index) => {
        const { label, value, unfinished, x0, x1, top } = column
        if (!value) return null
        if (!unfinished) return <path key={label} fill={index === (own < 0 ? columns.length - 1 : own) ? lit : other} d={`M${px(x0)} ${py(FOOT)}V${py(top)}H${px(x1)}V${py(FOOT)}Z`} />
        return (
          <g key={label}>
            <path fill="none" stroke={other} strokeWidth={5} d={hatch(column, 20)} />
            <path fill="none" stroke="#ffffff" strokeWidth={4} strokeDasharray="14 9" d={`M${at(x0 + 2, FOOT)}L${at(x0 + 2, top + 2)}L${at(x1 - 2, top + 2)}L${at(x1 - 2, FOOT)}`} />
          </g>
        )
      })}
      {/* The line of zero, but not under a period without data. */}
      <path fill="#ffffff" d={columns.map(({ value, x0, x1 }, index) => (value === null ? '' : `M${px(index === 0 ? 0 : x0 - GAP / 2)} ${FOOT}H${px(index === columns.length - 1 ? CARD_WIDTH : x1 + GAP / 2)}V${FOOT + 3}H${px(index === 0 ? 0 : x0 - GAP / 2)}Z`)).join('')} />
    </g>
  )
}

export function ColumnWords({ columns }: { readonly columns: readonly Placed[] }): ReactElement {
  const rooms = columns.map(({ x0, x1 }) => roomFor(x0 + PAD.left, x1 - PAD.right, ROOM))
  // All amounts in one size, that of the narrowest.
  const amount = Math.min(...columns.map((column, index) => (column.value === null ? AMOUNT.max : fitted({ text: column.amount, weight: 800, width: rooms[index]!.width, lines: 1, ...AMOUNT }).size)))
  return (
    <>
      {columns.map(({ label, unfinished, top }, index) => {
        // „ian.–nov. 2026" where it fits, else the year alone: the line under the figure says it too.
        const words = unfinished && measure(unfinished, LABEL, 600) <= rooms[index]!.width ? unfinished : label
        return (
          <Line key={label} x={rooms[index]!.x} y={top - WORDS + 2} size={LABEL} weight={600} soft>
            {words}
          </Line>
        )
      })}
      {columns.map(({ label, value, amount: words, top }, index) => {
        // That there are no data is no number: quieter than a zero, which it stands beside.
        const [size, weight] = value === null ? [LABEL, 600 as const] : [amount, 800 as const]
        return (
          <Line key={`${label} amount`} x={rooms[index]!.x} y={top - 7 - size * 1.1} size={size} weight={weight} soft={value === null}>
            {words}
          </Line>
        )
      })}
    </>
  )
}
