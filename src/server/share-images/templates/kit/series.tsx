import type { ReactElement } from 'react'
import { AXIS, CARD_WIDTH, FOOT, Line, measure, MEASURE, px, py } from './kit'

/** One period of a series: `value` null where the source has none. */
export type Period = { readonly label: string; readonly value: number | null }
type Bar = Period & { readonly x0: number; readonly x1: number; readonly top: number; readonly foot: number }
/** The words over the first and the last period: a label, and for the first its amount. */
type Words = { readonly x: number; readonly y: number; readonly right: boolean; readonly lines: readonly string[] }
export type Series = { readonly bars: readonly Bar[]; readonly zero: number; readonly words: readonly Words[] }

const SIZE = 28
const LEAD = 1.14
const SIDE = 20
/** The least a drawing keeps from the card's top, so that it stays under the words' first line. */
const TOP = 96

/**
 * One slim column a period from edge to edge, all from zero, below it where a value is negative. The columns under the card's words end
 * under them (`top`), those at the sides may rise beside them: one scale for all.
 */
export function seriesOf({ periods, first, top }: { readonly periods: readonly Period[]; readonly first: string; readonly top: number }): Series {
  const width = CARD_WIDTH / periods.length
  const gap = periods.length > 24 ? 4 : 6
  const known = periods.map(({ value }) => value ?? 0)
  const least = Math.min(0, ...known)
  const labels = [
    { lines: [periods[0]!.label, first], right: false },
    { lines: [periods[periods.length - 1]!.label], right: true },
  ].map((words) => ({ ...words, wide: Math.max(...words.lines.map((line) => measure(line, SIZE, 700))) }))
  const spanOf = ({ right, wide }: { readonly right: boolean; readonly wide: number }) => (right ? [CARD_WIDTH - SIDE - wide, CARD_WIDTH] : [0, SIDE + wide]) as [number, number]
  const under = (index: number, [from, to]: readonly [number, number]) => (index + 1) * width > from && index * width < to
  const limitOf = (index: number) =>
    Math.max(TOP, under(index, [AXIS - 24, AXIS + MEASURE + 24]) ? top : 0, ...labels.map((label) => (under(index, spanOf(label)) ? TOP + label.lines.length * SIZE * LEAD + 10 : 0)))
  // A column below zero begins at the line of zero, under the words as well.
  const scale = Math.min(...known.map((value, index) => (FOOT - limitOf(index)) / (Math.max(0, value) - least || Infinity)).filter((most) => most > 0))
  const zero = FOOT + least * scale
  const bars = periods.map((period, index) => {
    const height = (period.value ?? 0) * scale
    return { ...period, x0: index * width + (index > 0 ? gap / 2 : 0), x1: (index + 1) * width - (index < periods.length - 1 ? gap / 2 : 0), top: Math.min(zero, zero - height), foot: Math.max(zero, zero - height) }
  })
  const words = labels.map((label) => {
    const over = Math.min(...bars.filter((_, index) => under(index, spanOf(label))).map((bar) => bar.top))
    return { x: label.right ? CARD_WIDTH - SIDE : SIDE, y: over - 8 - label.lines.length * SIZE * LEAD, right: label.right, lines: label.lines }
  })
  return { bars, zero, words }
}

const FILL = { other: '#d8f5ff', own: '#1a3fb0', zero: '#0b0f3d' } as const
export function SeriesShapes({ series: { bars, zero } }: { readonly series: Series }): ReactElement {
  return (
    <g>
      {bars.map(({ label, value, x0, x1, top, foot }, index) =>
        value ? <path key={label} fill={index === bars.length - 1 ? FILL.own : FILL.other} d={`M${px(x0)} ${py(foot)}V${py(top)}H${px(x1)}V${py(foot)}Z`} /> : null,
      )}
      <path fill={FILL.zero} d={`M0 ${py(zero)}H${CARD_WIDTH}V${py(zero + 3)}H0Z`} />
    </g>
  )
}
export function SeriesWords({ series: { words } }: { readonly series: Series }): ReactElement {
  return (
    <>
      {words.flatMap(({ x, y, right, lines }) =>
        lines.map((line, index) => (
          <Line key={`${right} ${line}`} x={x} y={y + index * SIZE * LEAD} size={SIZE} right={right}>
            {line}
          </Line>
        )),
      )}
    </>
  )
}
