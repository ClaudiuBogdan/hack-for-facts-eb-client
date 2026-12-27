import { filingFor, filingForPair } from './filing'
import type { BudgetLine, Base } from './proposal'
import { allocationChange, breakdown, change, edition, flips } from './proposal'

type Cell = string | number | null

function encode(row: readonly Cell[]) {
  return row.map((value) => (typeof value === 'string' ? '"' + value.replace(/"/g, '""') + '"' : (value ?? ''))).join(';')
}

const filingColumns = ['link_estimat_2026', 'proiect_21_dec_2027_lei', 'modificare_21_23_dec_lei', 'link_proiect_21_dec']

function filingCells({ filed, url }: ReturnType<typeof filingFor>, values: { draft27: number | null; prelim26: number | null }) {
  return [
    values.prelim26 === null ? null : url,
    filed,
    filed === null || values.draft27 === null ? null : values.draft27 - filed,
    filed === null ? null : url,
  ]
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
    ...filingColumns,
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
      ...filingCells(filingFor(line), v),
    ])
  })
  return '\uFEFF' + [encode(columns), ...rows].join('\r\n') + '\r\n'
}

export function download(lines: readonly BudgetLine[], base: Base) {
  save(asCsv(lines, base), `buget-stat-2027-${lines[0].kind === 'institution' ? 'institutii' : 'domenii'}-${base}.csv`)
}

export function allocationCsv(line: BudgetLine, base: Base) {
  const header = encode([
    'editie',
    'cod_institutie',
    'institutie',
    'cod_domeniu',
    'domeniu',
    'proiect_2027_lei',
    'estimat_2026_lei',
    'initial_2026_lei',
    'prognoza_2027_din_2026_lei',
    'reper',
    'diferenta_lei',
    'variatie_procente',
    'anexa',
    'pagina',
    'rand',
    'link_proiect',
    'arhiva_2026',
    'fisier_2026',
    'rand_2026',
    ...filingColumns,
  ])
  const rows = breakdown(line).map(({ left, right, valuesRon: v, filed2027: pdf, xml2026Row }) => {
    const { delta, percent } = allocationChange(v, base)
    return encode([
      edition.release,
      right.code,
      right.name,
      left.code,
      left.name,
      v.draft27,
      v.prelim26,
      v.initial26,
      v.old27,
      base,
      delta,
      percent?.toFixed(2) ?? null,
      pdf?.annex ?? null,
      pdf?.page ?? null,
      pdf?.row ?? null,
      pdf?.url ?? null,
      xml2026Row === null ? null : edition.law2026.url,
      xml2026Row === null ? null : right.original2026.member,
      xml2026Row,
      ...filingCells(filingForPair(right.code, left.code), v),
    ])
  })
  return '\uFEFF' + [header, ...rows].join('\r\n') + '\r\n'
}

export function downloadAllocations(line: BudgetLine, base: Base) {
  save(allocationCsv(line, base), `buget-stat-2027-${line.id}-${base}.csv`)
}

function save(text: string, name: string) {
  const blob = new Blob([text], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.download = name
  link.href = url
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}
