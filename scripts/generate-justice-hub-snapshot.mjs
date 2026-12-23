#!/usr/bin/env node
/**
 * Regenerates `src/features/justice/lib/hub-snapshot.ts`: the court portal's
 * figures the justice front door (`/justice`) and its prototypes draw, read
 * from the production API's judicial roots. The portal's cases are captured
 * every day, so the figures are true of the day they are read (`capturedAt`)
 * and age until this is run again. Not while production loads the day's
 * cases: a read then mixes two days.
 *
 *   node scripts/generate-justice-hub-snapshot.mjs [--api <graphql url>]
 *
 * Every count is the API's: `judicialCaseload` for cases (by level, court,
 * matter, year and stage). The CCR series is kept as last read; the ECHR's
 * has its own script (`generate-justice-echr-snapshot.mjs`). The
 * reference year is the one before the newest modification's, but never one the
 * portal's move leaves incomplete (`lib/portal-move.ts`). A new year's cases
 * cannot be chosen on the pages until this is run again. No figure is
 * estimated or summed from another source.
 */
import { writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { parseArgs } from 'node:util'
// Node strips the types: the years' rule is the app's.
import { JUSTICE_INCOMPLETE_FROM } from '../src/features/justice/lib/portal-move.ts'

const { values } = parseArgs({ options: { api: { type: 'string', default: 'https://api.transparenta.eu/api/v1/graphql' } } })
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const out = resolve(root, 'src/features/justice/lib/hub-snapshot.ts')

async function gql(query, variables) {
  for (let attempt = 1; ; attempt += 1) {
    const response = await fetch(values.api, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'user-agent': 'transparenta-fixtures' },
      body: JSON.stringify({ query, variables }),
    })
    const json = await response.json().catch(() => null)
    if (json && !json.errors) return json.data
    if (attempt === 3) throw new Error(JSON.stringify(json?.errors ?? response.status).slice(0, 400))
  }
}

const LEVELS = ['judecatorie', 'tribunal', 'tribunal_militar', 'curte_de_apel', 'curte_militara_apel', 'inalta_curte']
/** The Portal's stage values with more than a few hundred cases (scrapper data brief E6), plus the ÎCCJ's own. */
const STAGES = [
  'Fond',
  'Apel',
  'ContestaţieNCPP',
  'Recurs',
  'RevizuireFond',
  'ContestatieinanulareApel',
  'RevizuireApel',
  'ContestatieinanulareFond',
  'RevizuireRecurs',
  'ContestatieinanulareRecurs',
  'ContestatieInAnulareNCPP',
  'RevizuireContestatieNCPP',
  'Recurs în interesul legii',
]

const AGGREGATE = `query($g: JudicialAggregateGroupBy!, $f: JudicialCasesFilter) { judicialCaseload(groupBy: $g, filter: $f) { denominator coverage groups { key label caseCount } } }`
async function caseload(groupBy, filter) {
  const data = await gql(AGGREGATE, { g: groupBy, f: filter })
  const { denominator, coverage, groups } = data.judicialCaseload
  if (coverage !== 1) throw new Error(`coverage ${coverage} for ${groupBy} ${JSON.stringify(filter)}`)
  return { total: denominator, groups: groups.map((group) => ({ key: group.key, count: group.caseCount })) }
}
const levelFilter = (levels) => ({ courtLevel: { in: levels } })
const asMap = (groups) => Object.fromEntries(groups.map((group) => [group.key, group.count]))

// ── freshness: the newest stored modification (Portal) and the newest archive date (ÎCCJ) ──
const NEWEST = `query($f: JudicialCasesFilter, $s: JudicialCaseSort) { judicialCases(filter: $f, sort: $s, dir: DESC, first: 1) { edges { node { sourceSlug sourceOpenedAt latestSourceModifiedAt } } } }`
const portalNewest = (await gql(NEWEST, { f: levelFilter(LEVELS.filter((level) => level !== 'inalta_curte')), s: 'modifiedAt' })).judicialCases.edges[0].node
const iccjNewest = (await gql(NEWEST, { f: levelFilter(['inalta_curte']), s: 'openedAt' })).judicialCases.edges[0].node
const portalModifiedAt = portalNewest.latestSourceModifiedAt
// Never a year the portal's move leaves incomplete, however late the read.
const year = Math.min(Number(portalModifiedAt.slice(0, 4)), JUSTICE_INCOMPLETE_FROM) - 1
console.log(`Portal newest modification ${portalModifiedAt}; ÎCCJ newest archive date ${iccjNewest.sourceOpenedAt}; reference year ${year}`)

// ── cases ──
const all = levelFilter(LEVELS)
const inYear = { ...all, year: { eq: year } }
const total = (await caseload('courtLevel', all)).total
const byLevelInYear = await caseload('courtLevel', inYear)
const byCourt = asMap((await caseload('court', all)).groups)
const byCourtInYear = asMap((await caseload('court', inYear)).groups)
const byYear = (await caseload('year', all)).groups
const matters = { inYear: (await caseload('category', inYear)).groups, byLevelInYear: {} }
for (const level of LEVELS) matters.byLevelInYear[level] = (await caseload('category', { ...levelFilter([level]), year: { eq: year } })).groups
const stages = []
for (const stage of STAGES) {
  const levelsInYear = await caseload('courtLevel', { ...inYear, stage: { in: [stage] } })
  stages.push({ stage, byLevelInYear: asMap(levelsInYear.groups) })
}

// ── courts ──
const courtList = (await gql(`{ judicialCourts { institutionCode courtLevel countyCode } }`)).judicialCourts
const courts = courtList.map((court) => ({
  code: court.institutionCode,
  level: court.courtLevel,
  county: court.countyCode,
  cases: byCourt[court.institutionCode] ?? 0,
  casesInYear: byCourtInYear[court.institutionCode] ?? 0,
}))

// ── the CCR's decisions: kept as last read ──
// Past a list's first page the API asks for a sign-in, so the series stays as it was read, with its day.
const { readAt, ccrByYear } = (await import(pathToFileURL(out).href)).JUSTICE_HUB_SNAPSHOT.decisions
const decisions = { readAt, ccrByYear }

const snapshot = {
  capturedAt: new Date().toISOString().slice(0, 10),
  asOf: { portalModifiedAt, iccjArchiveDate: iccjNewest.sourceOpenedAt },
  year,
  cases: { total, inYear: byLevelInYear.total, byLevelInYear: asMap(byLevelInYear.groups), byYear },
  matters,
  stages,
  courts,
  decisions,
}
// JSON with bare identifier keys and single-quoted strings, as the other generated snapshots read.
const literal = JSON.stringify(snapshot, null, 2)
  .replace(/"([A-Za-z_][A-Za-z0-9_]*)":/g, '$1:')
  .replace(/"((?:[^"\\]|\\.)*)"/g, (_, text) => `'${text.replace(/'/g, "\\'")}'`)
  // A flat object on one line: a court, a count.
  .replace(/\{\n\s*([^{}[\]]*?)\n\s*\}/g, (_, inner) => `{ ${inner.replace(/\n\s*/g, ' ')} }`)
writeFileSync(
  out,
  `/**\n * The court portal's figures for the justice front door, read from the judicial API on ${snapshot.capturedAt}.\n *\n * Generated by \`scripts/generate-justice-hub-snapshot.mjs\`; never edit a figure by hand.\n */\nimport type { JusticeHubSnapshot } from './hub-snapshot-types'\n\nexport const JUSTICE_HUB_SNAPSHOT: JusticeHubSnapshot = ${literal}\n`,
)
// The years alone, for the routes: a route that imported the snapshot would load it on every page.
const firstWhole = 2023
const lastCapture = Number(portalModifiedAt.slice(0, 4))
// Every year the capture holds a case in, newest first: each one can be asked of (all retained years have equal standing).
const caseYears = byYear
  .map((group) => Number(group.key))
  .filter((value) => Number.isInteger(value) && value <= lastCapture)
  .sort((a, b) => b - a)
writeFileSync(
  resolve(root, 'src/features/justice/lib/hub-years.ts'),
  `/**\n * The court portal capture's years, from the front door's snapshot read on ${snapshot.capturedAt}.\n *\n * Generated by \`scripts/generate-justice-hub-snapshot.mjs\` beside \`hub-snapshot.ts\`, so a route can know them without\n * loading the snapshot; never edit by hand.\n */\n\n/** The year the pages describe by default: the last one with every court on the portal read here (\`portal-move.ts\`). */\nexport const JUSTICE_REFERENCE_YEAR = ${year}\n/**\n * The first year of the dense capture: from it on each year holds well over a million cases, and the years before hold\n * only cases still active later. A fact of the capture, the same whatever year the pages describe; not a census of the\n * portal: no year is proved complete.\n */\nexport const JUSTICE_FIRST_WHOLE_YEAR = ${firstWhole}\n/** The year of the newest stored modification: the last one the pages draw. */\nexport const JUSTICE_LAST_CAPTURE_YEAR = ${lastCapture}\n/** The day the ÎCCJ's archive stops. */\nexport const JUSTICE_ARCHIVE_DATE = '${iccjNewest.sourceOpenedAt}'\n/** Every year the capture holds a case in, newest first; each one can be asked of. */\nexport const JUSTICE_CASE_YEARS: readonly number[] = [${caseYears.join(', ')}]\n`,
)
console.log(`wrote ${out}: ${total} cases, ${courts.length} courts, ${stages.length} stages; the CCR's decisions kept from ${decisions.readAt}`)
