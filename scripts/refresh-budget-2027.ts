// Refresh one reviewed parliamentary edition. Never fetch thousands of rows during a page request.
import assert from 'node:assert/strict'
import { readFile, writeFile } from 'node:fs/promises'
import { setTimeout as delay } from 'node:timers/promises'
import { APPROVED_RECORDS_QUERY } from '../src/features/national-budget/analytics/api/national-budget-queries'
import { budgetApprovedRecordConnectionSchema } from '../src/schemas/national-budget-api'
import reviewed from '../src/features/national-budget/proposal/api/budget.json'
import { budgetEdition } from '../src/features/national-budget/proposal/api/edition-2027'

const output = new URL('../src/features/national-budget/proposal/api/api-2027.json', import.meta.url)
const endpoint = new URL('/api/v1/graphql', process.env.VITE_API_URL || 'https://api.transparenta.eu')
const { editionId, snapshot: pinned } = budgetEdition(endpoint.origin)
const dev = endpoint.origin === 'https://dev-api.transparenta.eu'
assert(!dev || !process.argv.includes('--write'), 'Dev can only verify the production extract')

async function read(query: string, variables = {}) {
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ query, variables }),
    signal: AbortSignal.timeout(25_000),
  })
  assert(res.ok, res.statusText)
  const { data, errors } = await res.json()
  assert(!errors, JSON.stringify(errors))
  return data
}

const catalog = await read('{budgetNationalCatalog{snapshots{approved}}}')
const snapshot: string = catalog.budgetNationalCatalog.snapshots.approved
assert(snapshot)
const cells = new Map<string, { ron: string; sha256: string; annex: string }>()
for (const form of ['STATE_BUDGET_SYNTHESIS', 'STATE_BUDGET_AUTHORITY_DETAIL']) {
  const input = { source: { edition: { editionId, form } }, creditTypes: ['BUDGET_CREDITS'], rowRoles: ['CREDIT'] }
  const cursors = new Set<string>()
  let after: string | null = null
  do {
    await delay(350)
    const result = await read(APPROVED_RECORDS_QUERY, { input, expectedSnapshot: snapshot, first: 100, after })
    const page = budgetApprovedRecordConnectionSchema.parse(result.budgetApprovedRecords)
    assert.equal(page.snapshot, snapshot)
    assert.equal(page.unit, 'THOUSAND_LEI')
    for (const { node } of page.edges) {
      assert.equal(node.creditType, 'BUDGET_CREDITS')
      const { capitol, subcapitol, paragraf, grupa, titlu, articol, alineat } = node.codes
      // The programme breakdown repeats the same chapter codes. Only unqualified chapter totals count.
      if (subcapitol || paragraf || grupa || titlu || articol || alineat || node.contextLabel?.startsWith('[Program ')) continue
      const authority = form === 'STATE_BUDGET_SYNTHESIS' ? '' : node.authority.code
      const key = authority + '/' + (capitol === '5001' ? '' : capitol)
      const slots = node.values.filter(v => v.measureYear === 2027)
      assert.equal(slots.length, 1)
      const [slot] = slots
      assert.equal(slot.measure, 'APPROVED')
      assert.equal(slot.field, 'PROGRAM_2027')
      assert(slot.value && /^\d+$/.test(slot.value))
      assert(!cells.has(key), 'Duplicate allocation ' + key)
      cells.set(key, { ron: String(BigInt(slot.value) * 1000n), sha256: node.document.sha256, annex: node.annex })
    }
    if (!page.pageInfo.hasNextPage) break
    after = page.pageInfo.endCursor
    assert(after && !cursors.has(after) && cursors.size < 70, 'Incomplete pagination')
    cursors.add(after)
  } while (after)
  console.log(form, cursors.size + 1, 'pages')
}

const state = reviewed.stateBudget
const amounts: Record<string, string | null> = {}
function take(key: string, expected: string | null, pdf: { sha256: string; annex?: string } | null) {
  const row = cells.get(key)
  assert.equal(row?.ron ?? null, expected, 'Amount differs from reviewed PDF ' + key)
  if (pdf) {
    assert.equal(row?.sha256, pdf.sha256, 'Wrong document ' + key)
    if (pdf.annex) assert.equal(row?.annex, pdf.annex, 'Wrong annex ' + key)
  } else assert(!row && (key === '13/61' || key === '65/56'))
  amounts[key] = row?.ron ?? null
  cells.delete(key)
}
assert.equal(cells.size, 208)
take('/', state.expenditureRon.draft27, state.sources[0])
for (const r of state.authorities) take(r.code + '/', r.valuesRon.draft27, r.filed2027)
for (const r of state.functions) take('/' + r.code, r.valuesRon.draft27, r.filed2027)
for (const r of state.crosswalk) take(r.authority + '/' + r.function, r.valuesRon.draft27, r.filed2027)
assert.equal(cells.size, 0)
const bytes = JSON.stringify({ editionId, snapshot, amounts }, null, 2) + '\n'
if (dev) {
  assert.equal(snapshot, pinned)
  assert.deepEqual(amounts, JSON.parse(await readFile(output, 'utf8')).amounts)
} else if (process.argv.includes('--write')) await writeFile(output, bytes)
else assert.equal(await readFile(output, 'utf8'), bytes)
console.log('Verified 208 amounts and two missing pairs against the reviewed edition', snapshot)
