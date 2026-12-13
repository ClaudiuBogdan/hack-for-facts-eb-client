import '@/lib/install-url-state-codec'
import { describe, expect, it } from 'vitest'
import { encodeUrlState as encodeChartState } from './url-state-codec'
import { parseAppSearch, stringifyAppSearch } from './router-search-codec'
import { chartUrlStateSchema } from '@/schemas/chart-search'

/**
 * The chart page's address carries its chart compressed under `z` (src/lib/url-state-codec.ts). Inside the app
 * the search keeps `chart` as the chart object, so the page, its store and every link builder are unchanged: the
 * codec packs it when writing an address and unpacks it when reading one.
 */

const entity_cuis = Array.from({ length: 100 }, (_, index) => String(4266669 + index * 7919))
const chart = {
  id: '2e954269',
  title: 'Trend pentru Cheltuieli: învățământ',
  config: { chartType: 'line', color: '#000000' },
  series: Array.from({ length: 11 }, (_, index) => ({
    id: `s${index}`,
    type: 'line-items-aggregated-yearly',
    label: `Capitolul ${50 + index}`,
    filter: { account_category: 'ch', entity_cuis, functional_prefixes: [String(50 + index)] },
    enabled: true,
    config: { color: '#0062ff', showDataLabels: false },
  })),
  annotations: [],
}

const read = (address: string) => parseAppSearch(address) as Record<string, unknown>

describe('the chart in the address', () => {
  it('is written compressed under z, not as JSON under chart', () => {
    const address = stringifyAppSearch({ chart, view: 'overview' })
    const params = new URLSearchParams(address)
    expect(params.get('chart')).toBeNull()
    expect(params.get('z')).toMatch(/^v1\.[A-Za-z0-9_-]+$/)
    expect(params.get('view')).toBe('overview')
    expect(address.length).toBeLessThan(2_600)
  })

  it('is read back as the same chart, under chart', () => {
    const search = read(stringifyAppSearch({ chart, view: 'overview', seriesId: 's3' }))
    expect(search).toEqual({ chart, view: 'overview', seriesId: 's3' })
  })

  it('reads a link written before compression, with the chart as JSON', () => {
    const old = `?chart=${encodeURIComponent(JSON.stringify(chart))}&view=overview`
    expect(read(old)).toEqual({ chart, view: 'overview' })
  })

  it('reads a token written elsewhere with the same codec', () => {
    expect(read(`?z=${encodeChartState(chart)}`)).toEqual({ chart })
  })

  it('keeps a token it cannot read as z, without a chart, so the page can say the link is damaged', () => {
    const token = encodeChartState(chart)
    const search = read(`?z=${token.slice(0, 40)}&view=overview`)
    expect(search.chart).toBeUndefined()
    expect(search.z).toBe(token.slice(0, 40))
    expect(search.view).toBe('overview')
  })

  it('writes a damaged link back as it came after the schema has read it, so the server does not redirect it', () => {
    const broken = encodeChartState(chart).slice(0, 40)
    const address = `?z=${broken}&view=config`
    const validated = chartUrlStateSchema.parse(read(address))
    expect(validated.z).toBe(broken)
    expect(stringifyAppSearch(validated)).toBe(address)
  })

  it('reads an old link’s chart even with a stray z beside it', () => {
    const old = `?chart=${encodeURIComponent(JSON.stringify(chart))}&z=${encodeChartState({})}`
    expect(read(old)).toEqual({ chart })
  })

  it('reads any z that is not a token as a damaged link, not as a broken page', () => {
    expect(chartUrlStateSchema.parse(read('?z=0')).z).toBe(0)
    expect(chartUrlStateSchema.parse(read('?z=%7B%22toString%22%3A0%7D')).z).toEqual({ toString: 0 })
  })

  it('reads the same address after writing it, so a server render does not redirect', () => {
    const address = stringifyAppSearch({ chart, view: 'overview' })
    expect(stringifyAppSearch(read(address))).toBe(address)
  })

  it('leaves every other search as it was', () => {
    expect(stringifyAppSearch({ q: 'Iași', page: 2 })).toBe('?q=Ia%C8%99i&page=2')
    expect(read('?q=Ia%C8%99i&page=2')).toEqual({ q: 'Iași', page: 2 })
    expect(stringifyAppSearch({ chart: 'not an object' })).toBe('?chart=not%20an%20object')
  })
})
