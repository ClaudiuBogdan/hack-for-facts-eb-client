import type { CountyCouncilResponse, ElectionResultTally, LocalMandatesResponse } from '@/schemas/elections-results'
import { foldLines, type LineCount } from './lines'

/**
 * The local elections' mandates folded into party lines: what the Mandate
 * view draws. Only this reduced shape is cached, seeded from the server and
 * sent in the page's HTML; the raw response (every vote row, every label)
 * stays inside the read.
 */

/** The local elections' general ballot day, 9 June 2024: the one day with national aggregates. */
export const LOCAL_2024 = 'ro:local:2024:2024-06-09'

/** A county council's two allocation phases, side by side: never summed. */
export type PhasePair = { readonly final?: readonly LineCount[]; readonly first: readonly LineCount[] | null; readonly second: readonly LineCount[] | null }

export type CountyMandates = { readonly issues?: readonly string[]; readonly code: string; readonly mayors: readonly LineCount[] | null; readonly councillors: readonly LineCount[] | null }

export type LocalMandates = {
  readonly issues?: readonly string[]
  /** `null`: the API has no figures there; never read as zero. */
  readonly mayors: readonly LineCount[] | null
  readonly councillors: readonly LineCount[] | null
  readonly countyCouncil: PhasePair
  /** Counties with an item; a county without one is absent, and so is a county whose item has no mandates. */
  readonly counties: readonly CountyMandates[]
  /** Counties the national figures leave out (`MISSING_SCOPE:county:XX`), mayor and council tallies together. */
  readonly missing: readonly string[]
  /** Counties the national mayor total leaves out: the scope of any comparison against that total. */
  readonly mayorMissing: readonly string[]
  /** Whether any national mandate line has a SUSPECT member. */
  readonly includesAnnulledMayorContest?: boolean
  readonly nationalCouncilReportOmission?: boolean
  readonly suspect: boolean
}

const MISSING_COUNTY = /^MISSING_SCOPE:county:([A-Z]{1,2})$/u

/** The counties a national aggregate leaves out, as its rows name them. */
export function missingCounties(groups: readonly (readonly ElectionResultTally[])[]): readonly string[] {
  const codes = new Set<string>()
  for (const tallies of groups)
    for (const tally of tallies)
      for (const issue of tally.issues) {
        const code = MISSING_COUNTY.exec(issue)?.[1]
        if (code) codes.add(code)
      }
  return [...codes].sort()
}

const mandatesOf = (tallies: readonly ElectionResultTally[] | undefined) => (tallies ? foldLines(tallies, 'mandates', 'final') : null)

const phasesOf = (tallies: readonly ElectionResultTally[] | undefined): PhasePair => ({
  first: tallies ? foldLines(tallies, 'mandates', 'man_1') : null,
  second: tallies ? foldLines(tallies, 'mandates', 'man_2') : null,
})

export function hasFinalMandateIssue(tallies: readonly { measure: string; allocationPhase: string; issues: readonly string[] }[] | undefined, issue: string): boolean {
  return tallies?.some((row) => row.measure === 'mandates' && row.allocationPhase === 'final' && row.issues.includes(issue)) ?? false
}

function talliesByCounty(page: LocalMandatesResponse['mayorCounties']) {
  const byCode = new Map<string, ElectionResultTally[]>()
  if (page.hasMore) throw new Error('Unfinished county mandate list')
  for (const item of page.items) {
    const code = item.place.countyCode
    if (!code || byCode.has(code)) throw new Error('Missing or repeated county code in mandate list')
    byCode.set(code, item.tallies)
  }
  return byCode
}

function mandateIssues(tallies: readonly ElectionResultTally[]) {
  const issues = [...new Set(tallies.filter(row => row.measure === 'mandates').flatMap(row => row.issues))]
  return issues.length ? { issues } : {}
}

export function localMandatesOf(raw: LocalMandatesResponse): LocalMandates {
  const mayorsBy = talliesByCounty(raw.mayorCounties)
  const councillorsBy = talliesByCounty(raw.councilCounties)
  const counties = [...new Set([...mayorsBy.keys(), ...councillorsBy.keys()])].map(code => ({
    ...mandateIssues([...(mayorsBy.get(code) ?? []), ...(councillorsBy.get(code) ?? [])]),
    code, mayors: mandatesOf(mayorsBy.get(code)), councillors: mandatesOf(councillorsBy.get(code)),
  }))
  const mayors = mandatesOf(raw.mayor?.tallies)
  const councillors = mandatesOf(raw.council?.tallies)
  return {
    ...mandateIssues([raw.mayor, raw.council, raw.county].flatMap(result => result?.tallies ?? [])),
    mayors,
    councillors,
    countyCouncil: phasesOf(raw.county?.tallies),
    ...(hasFinalMandateIssue(raw.mayor?.tallies, 'CONTAINS_ANNULLED_CONTEST') ? { includesAnnulledMayorContest: true } : {}),
    ...(hasFinalMandateIssue(raw.council?.tallies, 'NATIONAL_REPORT_OMITS_COMPETITOR') ? { nationalCouncilReportOmission: true } : {}),
    counties,
    missing: missingCounties([raw.mayor?.tallies ?? [], raw.council?.tallies ?? []]),
    mayorMissing: missingCounties([raw.mayor?.tallies ?? []]),
    suspect: [...(mayors ?? []), ...(councillors ?? [])].some((row) => row.suspect),
  }
}

export function countyCouncilOf(raw: CountyCouncilResponse): PhasePair {
  const tallies = raw.electionResult?.tallies
  const final = mandatesOf(tallies)
  return { ...phasesOf(tallies), ...(final ? {final} : {}) }
}
