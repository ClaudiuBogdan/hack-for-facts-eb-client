import type { BudgetLine, Base } from './proposal'
import { change, edition, flips } from './proposal'

type Cell = string | number | null

function encode(row: readonly Cell[]) {
  return row.map((value) => (typeof value === 'string' ? '"' + value.replace(/"/g, '""') + '"' : (value ?? ''))).join(';')
}

export function asCsv(lines: readonly BudgetLine[], base: Base) {
  // Stable field names. Integer amounts are in nominal lei. No localised display value enters a calculation.
  const columns = [
    'editie',
    'tip',
    'cod',
    'denumire_anexa',
    'proiect_2027_lei',
    'estimat_2026_lei',
    'initial_2026_lei',
    'prognoza_2027_din_2026_lei',
    'reper',
    'diferenta_lei',
    'variatie_procente',
    'sens_diferit_initial_vs_estimat',
    'anexa',
    'pagina',
    'rand',
    'link_proiect',
    'arhiva_2026',
    'fisier_2026',
    'rand_2026',
  ]
  const rows = lines.map((line) => {
    const { valuesRon: v, filed2027: pdf, original2026: xml } = line
    const { delta, percent } = change(v, base)
    return encode([
      edition.release,
      line.kind === 'institution' ? 'institutie' : 'domeniu',
      line.code,
      line.name,
      v.draft27,
      v.prelim26,
      v.initial26,
      v.old27,
      base,
      delta,
      percent === null ? null : percent.toFixed(2),
      flips(line) ? 1 : 0,
      pdf.annex,
      pdf.page,
      pdf.row,
      pdf.url,
      edition.law2026.url,
      xml.member,
      xml.row,
    ])
  })
  return '\uFEFF' + [encode(columns), ...rows].join('\r\n') + '\r\n'
}

export function download(lines: readonly BudgetLine[], base: Base) {
  const blob = new Blob([asCsv(lines, base)], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.download = `buget-stat-2027-${lines[0].kind === 'institution' ? 'institutii' : 'domenii'}-${base}.csv`
  link.href = url
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}
