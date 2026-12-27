import { budgetProposalSchema, type BudgetEntry } from '@/schemas/budget-proposal'
import reviewed from './budget.json'
import { amounts } from './api-2027.json'

// The public API supplies only the dated state-budget column. The comparison years,
// consolidated report and links to the original PDFs have separate sources.
const base = reviewed.stateBudget
const ron: Readonly<Record<string, string | null>> = amounts
export const edition = budgetProposalSchema.parse({
  ...reviewed,
  stateBudget: {
    ...base,
    expenditureRon: { ...base.expenditureRon, draft27: ron['/'] },
    functions: base.functions.map(row => ({ ...row, valuesRon: { ...row.valuesRon, draft27: ron['/' + row.code] } })),
    authorities: base.authorities.map(row => ({ ...row, valuesRon: { ...row.valuesRon, draft27: ron[row.code + '/'] } })),
    crosswalk: base.crosswalk.map(row => ({
      ...row,
      valuesRon: { ...row.valuesRon, draft27: ron[row.authority + '/' + row.function] },
    })),
  },
})
export const state = edition.stateBudget
export const total = state.expenditureRon
export const publicBudget = edition.consolidated
export const BASES = ['prelim26', 'initial26', 'old27'] as const
export type Base = (typeof BASES)[number]
export type Kind = 'domain' | 'institution'
export type BudgetLine = BudgetEntry & { readonly id: string; readonly kind: Kind }

function index(kind: Kind, rows: readonly BudgetEntry[]) {
  return rows
    .map((row): BudgetLine => ({ ...row, kind, id: (kind === 'domain' ? 'd' : 'i') + row.code }))
    .sort((a, b) => b.valuesRon.draft27 - a.valuesRon.draft27)
}

export const domains = index('domain', state.functions)
export const institutions = index('institution', state.authorities)
export const allLines = [...domains, ...institutions]

const byId = new Map(allLines.map((line) => [line.id, line]))
export function findLine(id?: string) {
  return id ? byId.get(id) : undefined
}

function requireLine(id: string) {
  const item = findLine(id)
  if (!item) throw new Error(`Unknown budget line: ${id}`)
  return item
}

// "65" is both Education and the special Finance appropriations. The prefix is part of the key.
export const pairs = state.crosswalk
  .map((cell) => ({
    ...cell,
    left: requireLine('d' + cell.function),
    right: requireLine('i' + cell.authority),
  }))
  .sort((a, b) => (b.valuesRon.draft27 ?? -1) - (a.valuesRon.draft27 ?? -1))

export function breakdown(line: BudgetLine) {
  return pairs
    .filter((pair) => pair.left === line || pair.right === line)
    .map((pair) => ({ ...pair, other: pair.left === line ? pair.right : pair.left }))
}

export function change(values: BudgetEntry['valuesRon'], base: Base) {
  const delta = values.draft27 - values[base]
  return { delta, percent: values[base] === 0 ? null : (delta / values[base]) * 100 }
}

export function flips(line: BudgetLine) {
  const a = change(line.valuesRon, 'prelim26').delta
  const b = change(line.valuesRon, 'initial26').delta
  return (a < 0 && b > 0) || (a > 0 && b < 0)
}

export function ordered(lines: readonly BudgetLine[], base: Base) {
  return [...lines].sort((a, b) => change(b.valuesRon, base).delta - change(a.valuesRon, base).delta)
}

// Blank cells are unpublished, never zero. Only the relative rate requires
// a non-zero base. Used by the screen and its download.
export function allocationChange(values: (typeof pairs)[number]['valuesRon'], base: Base) {
  const before = values[base]
  if (before === null || values.draft27 === null) return { delta: null, percent: null }
  const delta = values.draft27 - before
  return { delta, percent: before === 0 ? null : (delta / before) * 100 }
}
