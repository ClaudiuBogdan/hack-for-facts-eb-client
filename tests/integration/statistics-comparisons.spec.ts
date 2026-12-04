/** Explicit synthetic native publications; no fixture claims to be captured INS data. */
import type { Page } from '@playwright/test'
import { test, expect } from '../utils/api-guard'
const descriptor = {
  id: 'TEST',
  code: 'TEST',
  name_ro: 'Indicator de test',
  name_en: 'Test indicator',
  data_status: 'AVAILABLE',
  periodicity: ['ANNUAL'],
  dimension_count: 5,
  metadata: {
    revision_id: '1',
    custody_sha256: 'a'.repeat(64),
    transform_contract_sha256: 'b'.repeat(64),
  },
  dimensions: [
    {
      index: 0,
      type: 'CLASSIFICATION',
      label_ro: 'Categorie',
      classification_type: { code: 'D0' },
    },
    { index: 1, type: 'TERRITORIAL', classification_type: { code: 'D1' } },
    { index: 2, type: 'TERRITORIAL', classification_type: { code: 'D2' } },
    { index: 3, type: 'TEMPORAL', classification_type: null },
    { index: 4, type: 'UNIT_OF_MEASURE', classification_type: null },
  ],
}
function row(
  code: string,
  year: number,
  member: number,
  value: string | null,
  category = '100',
) {
  const level = code === 'B' ? 'NUTS3' : code === 'RO' ? 'NATIONAL' : 'LAU'
  return {
    id: `${code}:${member}:${year}:${category}`,
    dataset_code: 'TEST',
    value,
    value_status: value === null ? 'c' : null,
    time_period: { iso_period: String(year), year, periodicity: 'ANNUAL' },
    unit: { code: '0', symbol: 'pers.', name_ro: 'Persoane' },
    territory: {
      code,
      level,
      name_ro:
        code === 'B'
          ? 'București județ'
          : code === '179132'
            ? 'Municipiul București'
            : code === '179141'
              ? 'Sectorul 1'
              : code,
    },
    classifications: [
      { id: 'd0', type_code: 'D0', code: category, name_ro: 'Categorie sursă' },
      { id: 'd1', type_code: 'D1', code: '1' },
      { id: 'd2', type_code: 'D2', code: String(member) },
    ],
    dimensions: {
      geography: {
        pairs: [
          [1, 1],
          [2, member],
        ],
        resolution: 'EXACT',
        flags: [],
        qualified: false,
        resolvedTerritory: { code, level },
        contextTerritory: null,
        applicableRules: [],
      },
    },
  }
}
const baseRows = [
  row('B', 2024, 10, '123.450'),
  row('B', 2022, 10, '100'),
  row('179132', 2024, 20, null),
  row('179132', 2022, 20, '90'),
  row('179141', 2024, 30, '20'),
]
function link(extra: Record<string, unknown> = {}) {
  const params = new URLSearchParams({
    cod: 'TEST',
    teritorii: JSON.stringify(['cod:B', 'siruta:179132', 'siruta:179141']),
  })
  for (const [key, value] of Object.entries(extra))
    params.set(key, JSON.stringify(value))
  return '/ins/comparatii?' + params
}
type Call = { query: string; variables: Record<string, unknown> }
/**
 * The comparison's own source reads: one vector for all its territories. A
 * hover preloads the dataset pages it links to (router `defaultPreload:
 * 'intent'`), whose reads name one territory — those are not the
 * comparison's, and whether the pointer crosses a link is up to the layout.
 */
function isComparisonRead(variables: Record<string, unknown>): boolean {
  const filter = variables.filter as { territoryCodes?: string[] } | undefined
  return (filter?.territoryCodes?.length ?? 0) > 1
}
function comparisonReads(calls: readonly Call[]): Call[] {
  return calls.filter(
    (call) =>
      call.query.includes('InsSourceObservations') &&
      isComparisonRead(call.variables),
  )
}
async function mock(
  page: Page,
  opts: { ambiguous?: boolean; changed?: boolean; counties?: boolean } = {},
) {
  const dataset = { ...descriptor, has_county_data: opts.counties ?? false }
  const calls: Call[] = []
  await page.route('**/graphql', async (route) => {
    expect(new URL(route.request().url()).pathname).toBe('/api/v1/graphql')
    expect(route.request().headers()).not.toHaveProperty('authorization')
    const { query, variables = {} } = route.request().postDataJSON()
    calls.push({ query, variables })
    let data: unknown = {}
    if (query.includes('query InsComparisonDefaults')) {
      const output: Record<string, unknown> = { dataset }
      for (const [key, entity] of Object.entries(variables))
        if (key.startsWith('entity')) {
          const e = entity as { territoryCode?: string; sirutaCode?: string }
          const code = e.sirutaCode ?? e.territoryCode ?? 'RO'
          const observation =
            baseRows.find((r) => r.territory.code === code) ?? null
          output['d' + key.slice(6)] = [
            {
              dataset,
              observation,
              latestPeriod: observation?.time_period.iso_period ?? null,
              hasData: observation !== null,
              matchStrategy: observation
                ? 'PREFERRED_CLASSIFICATION'
                : 'NO_DATA',
              geographicWitnesses: [],
            },
          ]
        }
      data = output
    } else if (query.includes('query InsDatasetDetails'))
      data = { insDataset: dataset }
    else if (query.includes('query InsSourceObservations') && variables.filter?.territoryLevels?.includes('NUTS3')) {
      const nodes = [row('B', 2024, 10, '123.450'), row('RO', 2024, 1, '500')].map((observation) => ({
        ...observation, unit: { ...observation.unit, name_en: 'Persons' },
      }))
      data = { descriptor: dataset, insObservations: { nodes, pageInfo: { totalCount: nodes.length, hasNextPage: false, hasPreviousPage: false } } }
    } else if (
      query.includes('query InsSourceObservations') &&
      !isComparisonRead(variables)
    ) {
      // A dataset page preloaded on hover: nothing to answer for here.
      data = {
        descriptor: dataset,
        insObservations: {
          nodes: [],
          pageInfo: {
            totalCount: 0,
            hasNextPage: false,
            hasPreviousPage: false,
          },
        },
      }
    } else if (query.includes('query InsSourceObservations')) {
      const filter = variables.filter as {
        territoryCodes: string[]
        sourcePins?: { dimensionIndex: number; memberCode: string }[]
      }
      expect(filter).not.toHaveProperty('classificationValueCodes')
      expect(filter.sourcePins).toEqual([
        { dimensionIndex: 0, memberCode: '100' },
      ])
      const rows = baseRows.filter((r) =>
        filter.territoryCodes.includes(r.territory.code),
      )
      if (opts.ambiguous) rows.push(row('B', 2021, 11, '100'))
      // Short but progressing pages with unknown count exercise full collection.
      const offset = Number(variables.offset),
        nodes = rows.slice(offset, offset + 2)
      data = {
        descriptor:
          opts.changed && offset > 0
            ? {
                ...dataset,
                metadata: { ...descriptor.metadata, revision_id: '2' },
              }
            : dataset,
        insObservations: {
          nodes,
          pageInfo: {
            totalCount: -1,
            hasNextPage: offset + nodes.length < rows.length,
            hasPreviousPage: offset > 0,
          },
        },
      }
    } else if (query.includes('query InsDatasetDimensionValues')) {
      const index = Number(variables.dimensionIndex),
        id = index === 4 ? 0 : 100,
        type = index === 4 ? 'UNIT_OF_MEASURE' : 'CLASSIFICATION'
      data = {
        descriptor: dataset,
        insDatasetDimensionValues: {
          nodes: [
            {
              nom_item_id: id,
              dimension_type: type,
              label_ro: index === 4 ? 'Persoane' : 'Categorie sursă',
              classification_value:
                index === 4
                  ? null
                  : { type_code: `D${index}`, code: String(id) },
              unit: index === 4 ? { code: '0', name_ro: 'Persoane' } : null,
            },
          ],
          pageInfo: {
            totalCount: 1,
            hasNextPage: false,
            hasPreviousPage: false,
          },
        },
      }
    } else if (query.includes('query InsTerritories'))
      data = {
        insTerritories: {
          nodes: [],
          pageInfo: {
            totalCount: 0,
            hasNextPage: false,
            hasPreviousPage: false,
          },
        },
      }
    else if (query.includes('query InsDatasetsExplorer'))
      data = {
        insDatasets: {
          nodes: [],
          pageInfo: {
            totalCount: 0,
            hasNextPage: false,
            hasPreviousPage: false,
          },
        },
      }
    await route.fulfill({ json: { data } })
  })
  return calls
}
for (const language of ['en', 'ro'] as const)
  for (const width of [390, 1440]) {
    test.describe(`${language} ${width} native comparisons`, () => {
      test.use({ viewport: { width, height: 900 } })
      // The address alone decides the language (owner, 3 Dec 2026): each link names it.
      const inLanguage = (href: string) => (language === 'en' ? `${href}&lang=en` : href)
      test('uses complete paired source pages and preserves gaps/statuses/period selection', async ({
        page,
      }, testInfo) => {
        const calls = await mock(page)
        await page.goto(inLanguage(link()))
        // The standings answer first: the window's end, and a gap stays a gap.
        // In the language the address names, and only that one (language review, #6).
        const standings = page.getByRole('list', { name: language === 'en' ? 'Comparison result' : 'Rezultatul comparației' })
        await expect(standings).toContainText(/123[.,]45/, { timeout: 15000 })
        await expect(standings.getByRole('listitem').filter({ hasText: /municipiu|municipality/ })).toContainText('—')
        // Every value, verbatim with its INS flag, is one disclosure away.
        await page.getByRole('button', { name: /Toate valorile|All values/ }).click()
        const table = page.getByRole('table')
        await expect(table).toContainText('123.450')
        await expect(table).toContainText('[c]')
        await expect(table).toContainText('2023')
        await expect(table).toContainText('București')
        await expect(table).toContainText('Sectorul 1')
        const before = comparisonReads(calls).length
        expect(before).toBe(3)
        await page.locator('#comparison-period').click()
        await page.getByRole('option', { name: '2023', exact: true }).click()
        await expect(page).toHaveURL(
          (url) =>
            JSON.parse(url.searchParams.get('perioada') ?? 'null') === '2023',
        )
        // On a phone the start's control sits in the change column's header.
        await page
          .locator('#comparison-from, #comparison-from-compact')
          .locator('visible=true')
          .click()
        await page.getByRole('option', { name: '2022', exact: true }).click()
        await expect(page).toHaveURL(
          (url) => JSON.parse(url.searchParams.get('din') ?? 'null') === '2022',
        )
        expect(
          comparisonReads(calls).length,
        ).toBe(before)
        await page.screenshot({
          path: testInfo.outputPath(`ins-comparison-${language}-${width}.png`),
          fullPage: true,
        })
      })
      test.describe('county map', () => {
        test.use({ hasTouch: width === 390 })
        test('keeps the national figure while reading and toggling a county', async ({ page }) => {
          await mock(page, { counties: true })
          await page.goto(inLanguage(link()))
          const figure = page.locator('section[aria-labelledby="comparison-map-title"] figure')
          await figure.scrollIntoViewIfNeeded()
          const national = figure.getByText(language === 'en' ? 'Romania · 2024' : 'România · 2024', { exact: true })
          const county = figure.getByRole('checkbox', { name: /București/ })
          await expect(county).toBeChecked()
          if (width === 390) await county.tap()
          else await county.focus()
          const tooltip = figure.locator('[data-county-tooltip]')
          await expect(tooltip).toContainText(language === 'en' ? 'ranked 1 of 1' : 'locul 1 din 1')
          await expect(tooltip).toContainText(language === 'en' ? 'in the comparison' : 'în comparație')
          await expect(national.locator('..')).toContainText(language === 'en' ? /500\.00\s+Persons/ : /500,00\s+Persoane/)
          await expect(tooltip).toBeInViewport()
          if (width === 390) {
            await expect(county).toBeChecked()
            await tooltip.getByRole('button', { name: language === 'en' ? 'Remove București from the comparison' : 'Scoate București din comparație' }).tap()
          } else await county.press('Space')
          await expect(page).toHaveURL((url) => JSON.stringify(JSON.parse(url.searchParams.get('teritorii') ?? 'null')) === JSON.stringify(['siruta:179132', 'siruta:179141']))
        })
      })

      test('keeps malformed URL intent without replacing it with example/default data', async ({
        page,
      }) => {
        const calls = await mock(page)
        await page.goto(inLanguage(link({ clasificari: ['SEX:TOTAL'] })))
        // The address keeps the intent; the alert only names what to fix.
        const invalid =
          /Selecția din adresă nu este validă|The selection in the address is not valid/
        const keepsIntent = (url: URL) =>
          JSON.stringify(
            JSON.parse(url.searchParams.get('clasificari') ?? 'null'),
          ) === JSON.stringify(['SEX:TOTAL'])
        await expect(page.getByRole('alert')).toContainText(invalid, {
          timeout: 15000,
        })
        await expect(page).toHaveURL(keepsIntent)
        expect(
          comparisonReads(calls).length,
        ).toBe(0)
        expect(
          calls.filter((c) => c.query.includes('InsComparisonDefaults')).length,
        ).toBe(0)
        await page.reload()
        await expect(page.getByRole('alert')).toContainText(invalid)
        await expect(page).toHaveURL(keepsIntent)
      })
      test('keeps equal-valued disjoint source alternatives unavailable', async ({
        page,
      }) => {
        await mock(page, { ambiguous: true })
        // 2023 is a year no row has: it stays the window's end, not the latest.
        await page.goto(inLanguage(link({ perioada: '2023' })))
        await expect(
          page
            .getByRole('listitem')
            .filter({ hasText: /Mai multe serii|Multiple source/ }),
        ).toContainText('București', { timeout: 15000 })
        await page.getByRole('button', { name: /Toate valorile|All values/ }).click()
        const table = page.getByRole('table')
        await expect(table).toContainText(/Mai multe serii|Multiple source/)
        await expect(table).toContainText('2023')
        await expect(table).not.toContainText('123.450')
        const sourceLink = table.getByRole('link').first()
        const href = await sourceLink.getAttribute('href')
        expect(href).not.toBeNull()
        const sourceUrl = new URL(href!, 'http://localhost')
        expect(
          JSON.parse(sourceUrl.searchParams.get('clasificari') ?? 'null'),
        ).toEqual(['D0:100'])
        expect(
          JSON.parse(sourceUrl.searchParams.get('unitate') ?? 'null'),
        ).toBe('0')
        await expect(page.locator('#comparison-period')).toContainText('2023')
      })
    })
  }
test('publication changes never display a partial comparison', async ({
  page,
}) => {
  await mock(page, { changed: true })
  await page.goto(link())
  await expect(
    page.getByRole('button', { name: /Reîncearcă|Retry|Try again/ }).first(),
  ).toBeVisible({ timeout: 15000 })
  await expect(page.getByRole('table')).toHaveCount(0)
})

for (const [reason, dataset] of [
  ['UNKNOWN', null],
  [
    'CATALOG_ONLY',
    { ...descriptor, data_status: 'CATALOG_ONLY', metadata: null },
  ],
] as const) {
  test(`dataset ${reason} offers another indicator without futile retry`, async ({
    page,
  }) => {
    const calls = await mock(page)
    await page.route('**/api/v1/graphql', async (route) => {
      const body = route.request().postDataJSON()
      if (body.query.includes('InsComparisonDefaults')) {
        await route.fulfill({ json: { data: { dataset } } })
      } else await route.fallback()
    })
    await page.goto(link())
    await expect(
      page.getByRole('status').filter({
        hasText:
          reason === 'UNKNOWN'
            ? /Indicatorul nu a fost găsit|Indicator not found/
            : /observațiile nu au fost încă publicate|observations have not been published/,
      }),
    ).toBeVisible()
    await expect(page.getByRole('table')).toHaveCount(0)
    await expect(
      page.getByRole('button', { name: /Reîncearcă|Retry|Try again/ }),
    ).toHaveCount(0)
    expect(
      comparisonReads(calls),
    ).toHaveLength(0)
  })
}

// Each axis is a section of the selection panel, named for its axis: the
// classification by its INS label, the unit by the page's own words.
const CATEGORY_SECTION = /^Categorie/
const UNIT_SECTION = /^(Unitate de măsură|Unit of measure)/
for (const scenario of [
  { field: 'unitate', section: CATEGORY_SECTION, option: 'Categorie sursă' },
  { field: 'clasificari', section: UNIT_SECTION, option: 'Persoane' },
  { field: 'frecventa', section: UNIT_SECTION, option: 'Persoane' },
] as const) {
  test(`editing another source control preserves explicit null ${scenario.field}`, async ({
    page,
  }) => {
    const calls = await mock(page)
    await page.goto(
      link({
        clasificari: ['D0:100'],
        unitate: '0',
        frecventa: 'ANNUAL',
        [scenario.field]: null,
      }),
    )
    await expect(page.getByRole('alert')).toBeVisible()
    await page.getByRole('button', { name: scenario.section }).click()
    await page.getByRole('option', { name: scenario.option }).click()
    await expect(page).toHaveURL(
      (url) => url.searchParams.get(scenario.field) === 'null',
    )
    await expect(page.getByRole('alert')).toBeVisible()
    expect(
      comparisonReads(calls),
    ).toHaveLength(0)
    await page.reload()
    await expect(page.getByRole('alert')).toBeVisible()
    await expect(page).toHaveURL(
      (url) => url.searchParams.get(scenario.field) === 'null',
    )
  })
}

test('reads six territories in one defaults document under the server’s field cap', async ({ page }) => {
  const calls = await mock(page)
  const params = new URLSearchParams({
    cod: 'TEST',
    teritorii: JSON.stringify(['cod:B', 'siruta:179132', 'siruta:179141', 'siruta:54975', 'siruta:155243', 'siruta:95060']),
  })
  await page.goto('/ins/comparatii?' + params)
  const standings = page.getByRole('list', { name: /Rezultatul comparației|Comparison result/ })
  await expect(standings).toContainText(/123[.,]45/, { timeout: 15000 })
  await expect(standings.getByRole('listitem')).toHaveCount(6)
  const defaults = calls.filter((call) => call.query.includes('InsComparisonDefaults'))
  expect(defaults).toHaveLength(1)
  expect(Object.keys(defaults[0].variables).filter((key) => key.startsWith('entity'))).toHaveLength(6)
  // The server refuses a document past 500 field selections; „Cele mai mari
  // 6 orașe" was one until the per-alias selection was trimmed.
  const document = defaults[0].query.replace(/^\s*query\s+\w+\s*\([^)]*\)/u, '').replace(/\([^()]*\)/gu, '')
  const names = document.match(/[A-Za-z_][A-Za-z0-9_]*/gu) ?? []
  const aliases = document.match(/[A-Za-z_][A-Za-z0-9_]*\s*:/gu) ?? []
  expect(names.length - aliases.length).toBeLessThanOrEqual(500)
})
