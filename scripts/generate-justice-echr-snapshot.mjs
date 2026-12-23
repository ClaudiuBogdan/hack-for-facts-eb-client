#!/usr/bin/env node
/**
 * Regenerates `src/features/justice/lib/echr-snapshot.ts`: the European Court
 * of Human Rights' documents in cases against Romania, as production stores
 * them from HUDOC (`justice.decisions`, `hudoc_decision`, every row public).
 *
 * Read-only: one SELECT inside a READ ONLY transaction, run as the agent
 * read-only role. From the database and not the public API, whose lists ask
 * for a sign-in past their first page. Connection details come from the libpq
 * environment (see `generate-companies-hub-snapshot.mjs`, which reads the
 * same way); `pg` is loaded from the sibling server checkout.
 *
 *   set -a; . ~/.config/transparenta-server/zeus-redesign-psql.env; set +a
 *   PGSSLMODE=no-verify node scripts/generate-justice-echr-snapshot.mjs [--server-repo <path>]
 *
 * Three files, one read: the page's snapshot, the years a route knows it by,
 * and the judgments by year the front door draws. The years start with the
 * first judgment's: HUDOC's older documents are decisions alone.
 *
 * HUDOC stores a document once per language, so the English and French
 * versions are merged: a judgment by its ECLI, a decision or a communicated
 * case by its date and applications (they carry no ECLI). An application is
 * counted once, in the year of its first judgment in the capture; a later
 * judgment deciding only applications already judged (`followUp`) counts as
 * a judgment, not its applications again. The API stores no
 * title and no applicant's name, and none is looked for. Resolutions, legal
 * summaries and advisory requests are left out: the page counts judgments,
 * decisions and communicated cases only.
 */
import { writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const out = resolve(root, 'src/features/justice/lib/echr-snapshot.ts')

const { values } = parseArgs({ options: { 'server-repo': { type: 'string', default: resolve(root, '../hack-for-facts-eb-server') } } })
const { Client } = createRequire(resolve(values['server-repo'], 'package.json'))('pg')

const db = new Client({ statement_timeout: 60_000, application_name: 'client-justice-echr-snapshot' })
await db.connect()
let rows
try {
  await db.query('begin transaction isolation level repeatable read read only')
  const answer = await db.query(
    `select source_ref as "sourceRef", decision_date::text as "decisionDate", decision_kind as "decisionKind", ecli, application_no as "applicationNo",
            attrs ->> 'languageisocode' as language, attrs ->> 'respondent' as respondent, privacy_class as "privacyClass"
       from justice.decisions
      where source_system = 'hudoc_decision'
      order by decision_date, source_ref`,
  )
  rows = answer.rows
  await db.query('rollback')
} finally {
  await db.end()
}
const restricted = rows.filter((row) => row.privacyClass !== 'public').length
if (restricted > 0) throw new Error(`${restricted} HUDOC rows are not public: decide what the page may show before regenerating`)

/** HUDOC's document types, English and French: HEJUD/HFJUD judgments, HEDEC/HFDEC decisions, HECOM/HFCOM communicated cases. */
const FAMILIES = { hejud: 'judgment', hfjud: 'judgment', hedec: 'decision', hfdec: 'decision', hecom: 'communicated', hfcom: 'communicated' }
const LANGUAGES = { ENG: 'en', FRE: 'fr' }
const applicationsOf = (row) => (row.applicationNo ?? '').split(';').map((value) => value.trim()).filter(Boolean)

const judgments = new Map()
const documents = new Map()
for (const row of rows) {
  const family = FAMILIES[row.decisionKind ?? '']
  if (!family || !row.decisionDate) continue
  const applications = applicationsOf(row)
  if (family !== 'judgment') {
    documents.set(`${family}|${row.decisionDate}|${[...applications].sort().join(';')}`, { family, year: Number(row.decisionDate.slice(0, 4)) })
    continue
  }
  if (!row.ecli) throw new Error(`judgment ${row.sourceRef} has no ECLI`)
  const judgment = judgments.get(row.ecli) ?? { ecli: row.ecli, date: row.decisionDate, applications, versions: [] }
  if (judgment.date !== row.decisionDate) throw new Error(`${row.ecli}: two dates`)
  const language = LANGUAGES[row.language]
  if (language) judgment.versions.push({ language, item: row.sourceRef })
  const respondents = String(row.respondent ?? 'ROU').split(';').filter((code) => code !== 'ROU')
  if (respondents.length > 0) judgment.alsoAgainst = respondents
  judgments.set(row.ecli, judgment)
}

const list = [...judgments.values()]
  .map((judgment) => ({ ...judgment, versions: judgment.versions.sort((a, b) => a.language.localeCompare(b.language)) }))
  .sort((a, b) => b.date.localeCompare(a.date) || a.ecli.localeCompare(b.ecli))
const years = new Map()
const yearOf = (year) => years.get(year) ?? years.set(year, { year, judgments: 0, applications: 0, decisions: 0, communicated: 0 }).get(year)
// Oldest first: a judgment whose every application an earlier one decided is a later judgment in the same case.
const judged = new Set()
for (const judgment of [...list].reverse()) {
  const entry = yearOf(Number(judgment.date.slice(0, 4)))
  const fresh = judgment.applications.filter((application) => !judged.has(application))
  if (fresh.length > 0 && fresh.length < judgment.applications.length) throw new Error(`${judgment.ecli} mixes new and judged applications: decide how to count it`)
  if (fresh.length === 0) judgment.followUp = true
  entry.judgments += 1
  entry.applications += fresh.length
  for (const application of judgment.applications) judged.add(application)
}
for (const document of documents.values()) yearOf(document.year)[document.family === 'decision' ? 'decisions' : 'communicated'] += 1

const firstYear = Number(list.at(-1).date.slice(0, 4))
// HUDOC publishes no communicated case before this year: none published is not none communicated, so a year before it holds null.
const firstCommunicated = Math.min(...[...years.values()].filter((entry) => entry.communicated > 0).map((entry) => entry.year))
for (const entry of years.values()) if (entry.year < firstCommunicated) entry.communicated = null

const snapshot = {
  capturedAt: new Date().toISOString().slice(0, 10),
  newest: rows.map((row) => row.decisionDate).filter(Boolean).sort().at(-1),
  years: [...years.values()].filter((entry) => entry.year >= firstYear).sort((a, b) => a.year - b.year),
  judgments: list,
}
// JSON with bare identifier keys and single-quoted strings, as the other generated snapshots read; a judgment on one line.
const literal = JSON.stringify(snapshot, null, 2)
  .replace(/"([A-Za-z_][A-Za-z0-9_]*)":/g, '$1:')
  .replace(/"((?:[^"\\]|\\.)*)"/g, (_, text) => `'${text.replace(/'/g, "\\'")}'`)
  .replace(/\{\n\s*([^{}]*?)\n\s*\}/g, (_, inner) => `{ ${inner.replace(/\n\s*/g, ' ')} }`)
  .replace(/\[\n\s*('[^'\n]*'(?:,\n\s*'[^'\n]*')*)\n\s*\]/g, (_, inner) => `[${inner.replace(/\n\s*/g, ' ')}]`)
  .replace(/\[\n\s*(\{[^\n]*\}(?:,\n\s*\{[^\n]*\})?)\n\s*\]/g, (_, inner) => `[${inner.replace(/\n\s*/g, ' ')}]`)
  .replace(/\{\n\s*([^{}]*?\[[^\n]*\][^{}]*?)\n\s*\}/g, (_, inner) => `{ ${inner.replace(/\n\s*/g, ' ')} }`)
writeFileSync(
  out,
  `/**\n * The European Court of Human Rights' judgments in cases against Romania, and its documents counted by year, read from the\n * production database's HUDOC documents on ${snapshot.capturedAt}.\n *\n * Generated by \`scripts/generate-justice-echr-snapshot.mjs\`; never edit by hand.\n */\nimport type { EchrSnapshot } from './echr-snapshot-types'\n\nexport const ECHR_SNAPSHOT: EchrSnapshot = ${literal}\n`,
)
// The years alone, for the route: a route module is in the entry every page loads, and must not load the snapshot.
const yearList = snapshot.years.map((entry) => entry.year)
writeFileSync(
  resolve(root, 'src/features/justice/lib/echr-years.ts'),
  `/**\n * The ECHR snapshot's years, read on ${snapshot.capturedAt}.\n *\n * Generated by \`scripts/generate-justice-echr-snapshot.mjs\` beside \`echr-snapshot.ts\`, so a route can know them without\n * loading the snapshot; never edit by hand.\n */\n\n/** The first and the last year the snapshot holds a document in; every year between holds one. */\nexport const ECHR_FIRST_YEAR = ${Math.min(...yearList)}\nexport const ECHR_LAST_YEAR = ${Math.max(...yearList)}\n/** The last year the capture holds whole (the one before its newest document's): the page describes it by default. */\nexport const ECHR_REFERENCE_YEAR = ${Number(snapshot.newest.slice(0, 4)) - 1}\n/** The newest document's date: where the running year stops. */\nexport const ECHR_NEWEST = '${snapshot.newest}'\n`,
)
// The judgments by year alone, for the front door: it must not load the snapshot to draw one chart.
const byYear = snapshot.years.map((entry) => `  { key: '${entry.year}', count: ${entry.judgments} },`).join('\n')
writeFileSync(
  resolve(root, 'src/features/justice/lib/echr-by-year.ts'),
  `/**\n * The ECHR's judgments in cases against Romania by year, one per ECLI, from the ECHR page's snapshot.\n *\n * Generated by \`scripts/generate-justice-echr-snapshot.mjs\` beside \`echr-snapshot.ts\`; never edit by hand.\n */\nimport type { HubCount } from './hub-snapshot-types'\n\nexport const ECHR_JUDGMENTS_BY_YEAR: readonly HubCount[] = [\n${byYear}\n]\n`,
)
console.log(`wrote ${out}: ${rows.length} rows, ${list.length} judgments (${list.filter((judgment) => judgment.followUp).length} later in a judged case), ${judged.size} applications, ${[...documents.values()].filter((d) => d.family === 'decision').length} decisions, ${[...documents.values()].filter((d) => d.family === 'communicated').length} communicated, newest ${snapshot.newest}`)
