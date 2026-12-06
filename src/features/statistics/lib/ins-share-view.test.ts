import { beforeEach, describe, expect, it } from 'vitest'
import { dynamicActivate } from '@/lib/i18n'
import { insShareRead, type InsShareRead } from '../test/ins-share-fixtures'
import { deriveDetailSeriesView } from './detail-series-view'
import { insShareView, type InsShareView } from './ins-share-view'
import { resolveDetailSelection } from './source-selection'
import type { StatisticsDatasetDetailSearch } from '@/schemas/statistics-search'

type Locale = 'ro' | 'en'

function viewOf(read: InsShareRead, { search = read.search, locale = 'ro' }: { search?: StatisticsDatasetDetailSearch; locale?: Locale } = {}): InsShareView | null {
  return insShareView({ dataset: read.tier0.dataset!, latest: read.tier0.latest, resolved: read.series, search, locale })
}

function seriesOf(view: InsShareView | null) {
  if (view?.state.kind !== 'series') throw new Error(`expected a series, got ${JSON.stringify(view?.state)}`)
  return view.state
}

/** What the page itself derives for the same read and address. */
function pageView(read: InsShareRead, search: StatisticsDatasetDetailSearch = read.search) {
  const selection = resolveDetailSelection({ search, dataset: read.tier0.dataset!, latest: read.tier0.latest, representative: read.series.representative })
  return deriveDetailSeriesView({ series: read.series.series ?? undefined, scope: selection.scope, canDerive: selection.canDerive, search, answered: true })
}

const newest = (read: InsShareRead) => {
  const rows = read.series.series!.observations
  return rows.reduce((a, b) => (b.time_period.iso_period > a.time_period.iso_period && b.time_period.periodicity === 'ANNUAL' ? b : a))
}

describe('insShareView', () => {
  beforeEach(async () => {
    await dynamicActivate('ro')
  })

  it('mirrors POP107D for Târgoviște', () => {
    const read = insShareRead('POP107D-siruta-65342')
    const view = viewOf(read)
    expect(view?.code).toBe('POP107D')
    expect(view?.title).toBe('Populatia dupa domiciliu la 1 ianuarie')
    expect(view?.place).toBe('Târgoviște, Dâmbovița')
    expect(view?.filters).toEqual([])
    expect(view?.cadence).toBe('ANNUAL')
    expect(view?.updated).toBe('2026-04-02')
    const state = seriesOf(view)
    expect(state.latest).toMatchObject({ value: 85122, text: '85.122', period: '2026', absent: false, status: null })
    expect(state.peak).toMatchObject({ value: 100971, period: '1997' })
    expect(state.rows).toHaveLength(35)
    const page = pageView(read)
    expect(state.latest.value).toBe(page.windowStats.latest?.value)
    expect(state.peak?.value).toBe(page.windowStats.peak?.value)
    expect(state.trough?.value).toBe(page.windowStats.trough?.value)
    expect(state.mean).toBe(page.windowStats.mean)
    expect(state.points.map((point) => point.period)).toEqual(page.chartSeries?.points.map((point) => point.period))
  })

  it('lists the selection as the page shows it, every axis but the territorial ones, with the unit', () => {
    const view = viewOf(insShareRead('POP107D-siruta-65342'))
    expect(view?.selection).toEqual([
      { label: 'Varste si grupe de varsta', value: 'Total' },
      { label: 'Sexe', value: 'Total' },
    ])
    expect(view?.unitName).toBe('Numar persoane')
  })

  it("uses the page's year window", () => {
    const read = insShareRead('POP107D-siruta-65342')
    const search = { ...read.search, din: 2000, pana: 2010 }
    const state = seriesOf(viewOf(read, { search }))
    expect(state.rows[0]?.period).toBe('2000')
    expect(state.latest.period).toBe('2010')
    expect(Number(state.peak?.period)).toBeGreaterThanOrEqual(2000)
    expect(Number(state.peak?.period)).toBeLessThanOrEqual(2010)
    expect(state.latest.value).toBe(pageView(read, search).windowStats.latest?.value)
  })

  it("carries the page's status on the latest value", () => {
    const flagged = insShareRead('POP107D-siruta-65342')
    ;(newest(flagged) as { value_status: string | null }).value_status = 'p'
    expect(seriesOf(viewOf(flagged)).latest).toMatchObject({ period: '2026', status: 'date provizorii', absent: false })

    const missing = insShareRead('POP107D-siruta-65342')
    Object.assign(newest(missing), { value: null, value_status: ':' })
    const state = seriesOf(viewOf(missing))
    // The page names the newest PUBLISHED period, never the year before passed off as the newest.
    expect(state.latest).toMatchObject({ period: '2026', absent: true, status: 'date indisponibile', text: '—' })
    expect(state.peak).toBeNull()
  })

  it('takes the cadence the page takes', () => {
    const read = insShareRead('SOM101E-siruta-65342')
    const view = viewOf(read)
    expect(view?.cadence).toBe('MONTHLY')
    const state = seriesOf(view)
    expect(state.points.length).toBeLessThanOrEqual(200)
    expect(state.points.map((point) => point.period)).toEqual(pageView(read).chartSeries?.points.map((point) => point.period))
    expect(viewOf(read, { search: { ...read.search, frecventa: 'ANNUAL' } })?.cadence).toBe('ANNUAL')
  })

  it('names counties and the country', () => {
    expect(viewOf(insShareRead('POP107D'))?.place).toBe('România')
    const noCounty = insShareRead('POP107D-siruta-65342')
    for (const row of noCounty.series.series!.observations) {
      const territory = (row.dimensions as { geography?: { resolvedTerritory?: { parentNameRo?: string | null } | null } } | undefined)?.geography?.resolvedTerritory
      if (territory) territory.parentNameRo = null
    }
    expect(viewOf(noCounty)?.place).toBe('Târgoviște')
  })

  it("names the place from the row's geography, whatever pinned it (review finding 2)", () => {
    const read = insShareRead('POP107D-siruta-65342')
    const pinned = viewOf(read, { search: { clasificari: ['D0:1', 'D1:105', 'D2:3078', 'D3:1112'], unitate: 9685 } as StatisticsDatasetDetailSearch })
    expect(pinned?.place).toBe('Târgoviște, Dâmbovița')
    expect(pinned?.siruta).toBe('65342')
    const national = insShareRead('POP107D')
    const explicit = viewOf(national, { search: { teritoriu: 'cod:RO' } as StatisticsDatasetDetailSearch })
    expect(explicit?.place).toBe('România')
    expect(explicit?.siruta).toBeNull()
  })

  it('falls back to Romanian names', async () => {
    await dynamicActivate('en')
    const read = insShareRead('POP107D-siruta-65342')
    expect(viewOf(read, { locale: 'en' })?.title).toBe('Legally resident population at January 1st')
    ;(read.tier0.dataset as { name_en: string | null }).name_en = ''
    expect(viewOf(read, { locale: 'en' })?.title).toBe('Populatia dupa domiciliu la 1 ianuarie')
  })

  it('draws a card when the page has no figure', () => {
    const catalog = insShareRead('POP107D')
    ;(catalog.tier0.dataset as { data_status: string }).data_status = 'CATALOG_ONLY'
    expect(viewOf(catalog)?.state).toEqual({ kind: 'card', reason: 'Set de date fără observații încărcate' })

    const window = insShareRead('POP107D-siruta-65342')
    // A window wholly outside the series shows the whole series on the page, so an empty one needs a cadence with no rows.
    const empty = viewOf(window, { search: { ...window.search, frecventa: 'MONTHLY' } })
    expect(empty?.state).toEqual({ kind: 'card', reason: 'Nicio observație la această frecvență' })
  })

  it('refuses what the page refuses', () => {
    const read = insShareRead('POP107D-siruta-65342')
    const refused = { ...read.series, series: null, issues: ['classifications'] } as unknown as InsShareRead['series']
    expect(insShareView({ dataset: read.tier0.dataset!, latest: read.tier0.latest, resolved: refused, search: read.search, locale: 'ro' })).toBeNull()
  })

  it('formats percentages as the page does', () => {
    const state = seriesOf(viewOf(insShareRead('SOM101F-siruta-65342')))
    expect(state.latest.text).toBe('0,6')
    expect(viewOf(insShareRead('SOM101F-siruta-65342'))?.unitWord).toBe('%')
  })
})

