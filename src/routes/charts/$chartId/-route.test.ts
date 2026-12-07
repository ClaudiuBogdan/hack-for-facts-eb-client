import { describe, expect, it } from 'vitest'
import { SeriesSchema, type Chart } from '@/schemas/charts'
import { createDefaultChart } from '@/schemas/constants'
import { Route } from './route'

/**
 * `/charts/$chartId` is a chart editor and a share view, drawn only in the browser from the address's own chart: no
 * curated public page, so no address of it belongs in a search index (gsc-duplicates-20261207). A link whose path
 * kept the route's placeholder (`/charts/$chartId`) never saves a chart under that name.
 */

type Search = { readonly chart: Chart; readonly view: string; readonly z?: string }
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

  it('opens a chart under its own id as before', () => {
    expect(thrownBy(() => options.beforeLoad({ params: { chartId: 'chart-a' }, search: { chart: drawn('chart-a'), view: 'overview' }, preload: false }))).toBeUndefined()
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
      { chart: drawn('$chartId'), view: 'overview' },
      // A damaged link: its chart could not be read.
      { chart: empty('chart-c'), view: 'overview', z: 'v1.cut' },
    ]
    for (const search of cases) {
      expect(thrownBy(() => options.beforeLoad({ params: { chartId: '$chartId' }, search, preload: false }))).toMatchObject({ options: { to: '/charts', replace: true } })
    }
  })
})
