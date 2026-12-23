import type { EchrJudgment, EchrSnapshot, EchrVersion, EchrYear } from './echr-snapshot-types'

/**
 * The ECHR page's model, pure: the snapshot's years and judgments, what a
 * year adds up to, and how long its applications waited. No figure here is
 * the Court's own statistic: the waits are read from the application
 * numbers (their suffix is the year an application was lodged), by
 * Transparenta.eu.
 */

/** The year an application was lodged, from its number's suffix (`6946/03` → 2003); null for a number of another shape. */
export function lodgedYear(application: string): number | null {
  const match = /^\d+\/(\d{2})$/u.exec(application.trim())
  if (!match?.[1]) return null
  const suffix = Number(match[1])
  // The Court received its first applications in 1959; a suffix of 59 or more is the 1900s.
  return suffix >= 59 ? 1900 + suffix : 2000 + suffix
}

/** The years from the oldest application a judgment decides to the judgment; null when no number gives a year. */
export function waitYears(judgment: Pick<EchrJudgment, 'date' | 'applications'>): number | null {
  const years = judgment.applications.map(lodgedYear).filter((year): year is number => year !== null)
  if (years.length === 0) return null
  return Number(judgment.date.slice(0, 4)) - Math.min(...years)
}

/** The median, the two middle values' mean for an even count; null for none. */
export function median(values: readonly number[]): number | null {
  if (values.length === 0) return null
  const sorted = [...values].sort((a, b) => a - b)
  const middle = Math.floor(sorted.length / 2)
  return sorted.length % 2 === 1 ? (sorted[middle] ?? null) : ((sorted[middle - 1] ?? 0) + (sorted[middle] ?? 0)) / 2
}

export function yearsOf(snapshot: EchrSnapshot): readonly number[] {
  return snapshot.years.map((entry) => entry.year)
}

/** „1998–2026": the years the snapshot holds. */
export function yearSpan(snapshot: EchrSnapshot): string {
  const years = yearsOf(snapshot)
  return years.length > 0 ? `${Math.min(...years)}–${Math.max(...years)}` : ''
}

/**
 * Every year from the first judgment's (1998) to `to` was checked against HUDOC's own search on the day `at`: the same
 * judgments against Romania, ECLI for ECLI, and as many decisions and communicated cases. By hand, after a check: a new
 * snapshot does not move it, and a test fails when the page opens on a year not checked.
 */
export const ECHR_CHECKED = { at: '2026-12-23', to: 2025 } as const

/** The last year the capture holds whole: the one before its newest document's. */
export function referenceYear(snapshot: EchrSnapshot): number {
  return Number(snapshot.newest.slice(0, 4)) - 1
}

/** Whether a year is whole or the capture's last, still running. */
export function yearState(snapshot: EchrSnapshot, year: number): 'running' | 'whole' {
  return year > referenceYear(snapshot) ? 'running' : 'whole'
}

export function judgmentsIn(snapshot: EchrSnapshot, year: number): readonly EchrJudgment[] {
  const prefix = `${year}-`
  return snapshot.judgments.filter((judgment) => judgment.date.startsWith(prefix))
}

export function yearEntry(snapshot: EchrSnapshot, year: number): EchrYear | null {
  return snapshot.years.find((entry) => entry.year === year) ?? null
}

/** The year's judgments that decide applications for the first time: the waits are theirs, not a later judgment's in the same case. */
export function firstJudgmentsIn(snapshot: EchrSnapshot, year: number): readonly EchrJudgment[] {
  return judgmentsIn(snapshot, year).filter((judgment) => !judgment.followUp)
}

function medianWaitOf(judgments: readonly EchrJudgment[]): number | null {
  return median(judgments.map(waitYears).filter((wait): wait is number => wait !== null))
}

export type EchrFigures = {
  readonly year: number
  readonly judgments: number
  /** The judgments of the year before; null when the snapshot has none. */
  readonly judgmentsBefore: number | null
  readonly applications: number
  /** The median wait of the year's first judgments, in years; null with none. */
  readonly medianWait: number | null
  /** The first judgments deciding more than one application. */
  readonly joined: number
  /** The later judgments in cases already judged. */
  readonly followUps: number
  /** Null in the years before HUDOC publishes any. */
  readonly communicated: number | null
  readonly decisions: number
  readonly state: 'running' | 'whole'
  /** The judgments' change on the year before, only between two whole years and from a count large enough to compare. */
  readonly change: number | null
}

/** Under this many judgments a percentage says nothing (1 in 2001, 27 in 2002). */
const COMPARABLE_FROM = 10

export function figuresOf(snapshot: EchrSnapshot, year: number): EchrFigures {
  const entry = yearEntry(snapshot, year)
  const first = firstJudgmentsIn(snapshot, year)
  const before = yearEntry(snapshot, year - 1)?.judgments ?? null
  const count = entry?.judgments ?? 0
  const compares = yearState(snapshot, year) === 'whole' && yearState(snapshot, year - 1) === 'whole' && before !== null && before >= COMPARABLE_FROM
  return {
    year,
    judgments: count,
    judgmentsBefore: before,
    applications: entry?.applications ?? 0,
    medianWait: medianWaitOf(first),
    joined: first.filter((judgment) => judgment.applications.length > 1).length,
    followUps: judgmentsIn(snapshot, year).length - first.length,
    communicated: entry?.communicated ?? null,
    decisions: entry?.decisions ?? 0,
    state: yearState(snapshot, year),
    change: compares ? (count - before) / before : null,
  }
}

/** Every year's median wait, for the years band. */
export function medianWaitByYear(snapshot: EchrSnapshot): ReadonlyMap<number, number | null> {
  return new Map(yearsOf(snapshot).map((year) => [year, medianWaitOf(firstJudgmentsIn(snapshot, year))]))
}

/** A judgment's page on HUDOC, in its language's interface. */
export function hudocUrl(version: EchrVersion): string {
  return `https://hudoc.echr.coe.int/${version.language === 'fr' ? 'fre' : 'eng'}?i=${encodeURIComponent(version.item)}`
}
