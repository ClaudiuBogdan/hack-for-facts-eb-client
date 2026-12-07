import { describe, expect, it } from 'vitest'
import { SeriesSchema, type Chart } from '@/schemas/charts'
import { createDefaultChart } from '@/schemas/constants'
import { Route } from './route'

/**
 * `/charts/$chartId` is a chart editor and a share view, drawn only in the browser from the address's own chart: no
 * curated public page, so no address of it belongs in a search index (gsc-duplicates-20261207). A link whose path
 * kept the route's placeholder (`/charts/$chartId`) never saves a chart under that name.
 */

type Search = { readonly chart: Chart; readonly view: string; readonly z?: string; readonly lang?: string }
type Head = { readonly meta?: readonly Record<string, string>[]; readonly links?: readonly Record<string, string>[] }
const options = Route.options as unknown as {
  readonly head: (context: { readonly params: { readonly chartId: string } }) => Head
  readonly beforeLoad: (context: { readonly params: { readonly chartId: string }; readonly search: Search; readonly preload: boolean }) => unknown
}

const SERIES = SeriesSchema.parse({ id: 'series-1', type: 'custom-series-value', label: 'Pragul', value: 5 })
const drawn = (id: string): Chart => ({ ...createDefaultChart(), id, title: 'Educație', series: [SERIES] }) as Chart
const empty = (id: string): Chart => ({ ...createDefaultChart(), id, series: [] }) as Chart

function thrownBy(run: () => unknown): unknown {
  try {
    run()
  } catch (thrown) {
    return thrown
  }
  return undefined
}

describe('/charts/$chartId', () => {
  it('keeps every chart address out of the index while its links are followed, and names no canonical', () => {
    for (const chartId of ['0a2ea5ac', '$chartId', '3f1c2b9e-1111-4222-8333-944455556666']) {
      const head = options.head({ params: { chartId } })
      expect(head.meta).toContainEqual({ name: 'robots', content: 'noindex,follow' })
      expect(head.links ?? []).not.toContainEqual(expect.objectContaining({ rel: 'canonical' }))
    }
  })

  it('opens a chart under its own id as before, a `$` in the id included (Codex review)', () => {
    for (const chartId of ['chart-a', '$budget']) {
      expect(thrownBy(() => options.beforeLoad({ params: { chartId }, search: { chart: drawn(chartId), view: 'overview' }, preload: false }))).toBeUndefined()
    }
  })

  it('gives a drawable chart whose own id is reserved a fresh one, rather than losing it (Codex review)', () => {
    for (const reserved of ['$chartId', 'undefined', 'new']) {
      const search = { chart: drawn(reserved), view: 'overview' }
      const thrown = thrownBy(() => options.beforeLoad({ params: { chartId: '$chartId' }, search, preload: false })) as {
        options: { to: string; params: { chartId: string }; search: Search }
      }
      expect(thrown.options.to).toBe('/charts/$chartId')
      expect(thrown.options.params.chartId).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/u)
      expect(thrown.options.search.chart.id).toBe(thrown.options.params.chartId)
      expect(thrown.options.search.chart.series).toHaveLength(1)
    }
  })

  it('keeps the reader’s language on the way to the chart list (Codex review)', () => {
    const search = { chart: empty('chart-e'), view: 'overview', lang: 'en' } as Search
    expect(thrownBy(() => options.beforeLoad({ params: { chartId: 'undefined' }, search, preload: false }))).toMatchObject({ options: { to: '/charts', search: { lang: 'en' } } })
  })

  it('moves a placeholder link that carries a chart to that chart’s own address', () => {
    const search = { chart: drawn('chart-a'), view: 'overview' }
    for (const chartId of ['$chartId', 'undefined', 'null', ' ']) {
      expect(thrownBy(() => options.beforeLoad({ params: { chartId }, search, preload: false }))).toMatchObject({
        options: { to: '/charts/$chartId', params: { chartId: 'chart-a' }, search, replace: true },
      })
    }
  })

  it('sends a placeholder link with nothing to draw to the chart list', () => {
    const cases: readonly Search[] = [
      { chart: empty('chart-b'), view: 'overview' },
      // A damaged link: its chart could not be read.
      { chart: empty('chart-c'), view: 'overview', z: 'v1.cut' },
    ]
    for (const search of cases) {
      expect(thrownBy(() => options.beforeLoad({ params: { chartId: '$chartId' }, search, preload: false }))).toMatchObject({ options: { to: '/charts', replace: true } })
    }
  })
})
