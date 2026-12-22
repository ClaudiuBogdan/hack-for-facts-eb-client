import { t } from '@lingui/core/macro'
import { BILLION, MILLION, clamp, remaining, type Bundle, type Chart } from '../flow-layout'
import { label } from '../names'
import { number } from '../numbers'

export function unitName(step: number) {
  if (step === BILLION) return t`1 miliard de lei`
  if (step === MILLION) return t`1 milion de lei`
  if (step === 10 * MILLION) return t`10 milioane de lei`
  if (step === 100 * MILLION) return t`100 de milioane de lei`
  return t`${number(step, 0)} lei`
}

export function shownValue(value: number, scale: number) {
  const size = value / (scale >= BILLION ? BILLION : MILLION)
  return size > 0 && size < 0.01 ? '<' + number(0.01) : number(size)
}

export function endName(row: Bundle, width: number) {
  const line = row.line
  if (!line) return t`Încă ${remaining.length} de instituții`
  if (line.id === 'i65') return t`Ministerul Finanțelor, Acțiuni generale`
  if (line.id === 'd51') return t`Autorități publice și acțiuni externe`
  // Leave room for both the subtotal and the total at the bottom of the chart.
  if (width < 1200 && line.id === 'd70') return t`Locuințe`
  if (width < 1030) {
    switch (line.id) {
      case 'd55':
        return t`Datorie publică`
      case 'd56':
        return t`Transferuri`
      case 'd68':
        return t({ message: 'Asistență socială', context: 'budget chapter' })
      case 'd61':
        return t`Ordine publică`
      case 'd83':
        return t`Agricultură`
      case 'd67':
        return t`Cultură`
      case 'd80':
        return t`Economie`
    }
  }
  if (line.id === 'd68') return t`Asigurări și asistență socială`
  return label(line)
}
export type End = { row: Bundle; first: boolean; compact: boolean; big: boolean; reach: number; y: number; height: number }

// Move only the labels when rows are close together. The chart and hit test
// always use the unmodified coordinates. All amounts appear in the table.
export function ends(chart: Chart, first: boolean) {
  const { phone, item, h } = chart
  if ((item && first) || (phone && !item && !first)) return []
  const group = first ? chart.left.group : chart.right.group
  const visible = group
    .filter((row) => {
      if (item) return row.dy >= (phone ? 58 : 38)
      if (phone) return row.mid < h * 0.147 || ['d65', 'd55'].includes(row.id) || (row.mid > h * 0.693 && row.dy > 20)
      return row.dy >= 13 || row.id === 'd70' || row.axis === 'institution'
    })
    .slice(0, item ? (phone ? 5 : 10) : undefined)
  const rows: End[] = visible.map((row) => {
    const compact = !!item || row.dy < 38 || !row.line || phone
    const big = row.amount >= 60 * BILLION
    // Reserve two lines for a wrapped caption, including the amount on hover.
    // These are the two responsive font sizes in paper.css, at 1.04 line height.
    const compactSize = clamp(chart.w * 0.0104, 13, 16)
    const regularSize = clamp(chart.w * 0.0112, 14, 18)
    const height = compact
      ? phone
        ? 38
        : Math.ceil(2.08 * compactSize)
      : Math.ceil(2.08 * regularSize + (big ? 29 : 1.37 * regularSize) + 2)
    const reach = item ? clamp(row.dy - 1, phone ? 39 : 24, 70) : compact ? (phone ? 37 : 24) : clamp(row.dy - 3, 24, 55)
    return { row, first, compact, big, reach, y: row.mid, height }
  })
  if (item) {
    if (phone && group.length === 1) rows[0].y = h * 0.883
    return rows
  }
  let cursor = 5
  const gap = phone ? 5 : 3
  for (const entry of rows) {
    entry.y = Math.max(entry.y, cursor + entry.height / 2)
    cursor = entry.y + entry.height / 2 + gap
  }
  // A highlighted label at the bottom may need an extra line for the subtotal.
  cursor = h - (phone ? 5 : 10)
  for (const entry of [...rows].reverse()) {
    entry.y = Math.min(entry.y, cursor - entry.height / 2)
    cursor = entry.y - entry.height / 2 - gap
    if (phone) {
      if (entry.row.id === 'd51') entry.y = Math.max(29, h * 0.055)
      if (entry.row.id === 'd55') entry.y = Math.max(74, h * 0.137)
      if (entry.row.id === 'd65') entry.y = h * 0.615
    }
  }
  return rows
}
