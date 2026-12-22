import { domains, institutions, pairs, total, type BudgetLine } from './api/proposal'

export const COLOR: Record<string, string> = {
  '51': '#425db3',
  '68': '#a95783',
  '55': '#7058a6',
  '65': '#008974',
  '61': '#bb752c',
  '56': '#547890',
  '60': '#89802b',
  '84': '#3380b2',
  '83': '#5e9f53',
  '66': '#a46152',
}
export const OTHER = '#8390ad'

export const HEIGHT = 562
const WIDTH = 730
const TOP = 10
const unit = 0.62 / 1e9

export type Row = {
  readonly key: string
  readonly lines: readonly BudgetLine[]
  readonly amount: number
  readonly y: number
  readonly height: number
}

function lanes(lines: readonly BudgetLine[], other: string): Row[] {
  const groups = [...lines.slice(0, TOP).map((line) => [line]), lines.slice(TOP)]
  const amounts = groups.map((group) => group.reduce((sum, row) => sum + row.valuesRon.draft27, 0))
  const slots = amounts.map((value) => Math.max(43, value * unit + 8))
  const spacing = (HEIGHT - slots.reduce((sum, slot) => sum + slot, 0)) / slots.length
  let top = 0
  return groups.map((group, i) => {
    const height = amounts[i] * unit
    const slot = slots[i] + spacing
    const y = top + (slot - height) / 2
    top += slot
    return { key: group.length === 1 ? group[0].id : other, amount: amounts[i], lines: group, y, height }
  })
}

export const left = lanes(domains, 'more-domains')
export const right = lanes(institutions, 'more-institutions')

// Reserve label space independently. Both ends of every band use the same lei-to-pixel ratio,
// including tiny or grouped transfers. There is no minimum visible amount.
function weave() {
  const to = right.map((row) => row.y)
  const paths = []
  for (const source of left) {
    let y = source.y
    for (const [j, target] of right.entries()) {
      const amount = pairs.reduce(
        (sum, pair) => (source.lines.includes(pair.left) && target.lines.includes(pair.right) ? sum + (pair.valuesRon.draft27 ?? 0) : sum),
        0,
      )
      if (!amount) continue
      const height = amount * unit
      const a = y,
        b = to[j]
      const path = `M0 ${a} C320 ${a} 410 ${b} ${WIDTH} ${b} L${WIDTH} ${b + height} C410 ${b + height} 320 ${a + height} 0 ${a + height} Z`
      // Preserve the quantitative area. For paths thinner than one pixel, draw
      // an extra centreline on focus only, just like a selection outline.
      const middle = height / 2
      const trace = height < 1 ? `M0 ${a + middle} C320 ${a + middle} 410 ${b + middle} ${WIDTH} ${b + middle}` : undefined
      paths.push({ source, target, amount, trace, path: path.replace(/\d+\.\d+/g, (n) => Number(n).toFixed(4)) })
      y += height
      to[j] += height
    }
  }
  return paths
}

export const ribbons = weave()
export const viewBox = `0 0 ${WIDTH} ${HEIGHT}`
export const share = (value: number) => (value / total.draft27) * 100
