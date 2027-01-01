import { beforeEach, describe, expect, it, vi } from 'vitest'
import publicRead from '@/features/map-viewer/model/__fixtures__/public-read-test-map.json'
import { AdvancedMapAnalyticsApiError } from '@/features/advanced-map-analytics/api/advanced-map-analytics-transport'
import { handleCompanyShareImageRequest } from './company-route'
import { handleMapShareImage } from './map-route'
import { staticImage } from './service'

const read = vi.hoisted(() => vi.fn())
vi.mock('@/features/advanced-map-analytics/api/advanced-map-analytics-transport', async importOriginal => ({
  ...await importOriginal<typeof import('@/features/advanced-map-analytics/api/advanced-map-analytics-transport')>(),
  fetchPublicMapPayload: read,
}))

const publicId = publicRead.data.publicId
const request = new Request(`https://transparenta.eu/maps/public/${publicId}/share-image`)

beforeEach(() => {
  vi.stubGlobal('window', undefined)
  read.mockReset()
})

describe('public map share image', () => {
  it('rejects internal map IDs before reading data', async () => {
    await handleMapShareImage(request, publicRead.data.mapId)
    expect(read).not.toHaveBeenCalled()
  })

  it('uses the saved gradient for grouped data and drops an unsafe palette', async () => {
    const { loadMapShare } = await import('./adapters/map')
    const data = structuredClone(publicRead.data)
    const state = data.snapshot.state
    state.series = state.series.filter(s => s.id !== 'population-2021')
    state.activeSeriesId = 'expenses-metro'
    const load = () => loadMapShare({ params: { publicId }, signal: request.signal })
    read.mockResolvedValue(data)
    const image = (await load())?.image
    expect(image).toBeTruthy()
    const svg = Buffer.from(image!.split(',')[1]!, 'base64').toString()
    expect(svg).toContain('#ff1900')
    expect(svg).toContain('#fff49e')
    state.binsPresets[0]!.config.noData.color = 'url(https://example.com)'
    expect((await load())?.image).toBeNull()
  })

  it('waits for the figures, and draws no picture without them', async () => {
    const { loadMapShare } = await import('./adapters/map')
    const { groupedSeriesData: _figures, ...data } = publicRead.data
    read.mockResolvedValue(data)
    await expect(loadMapShare({ params: { publicId }, signal: request.signal })).rejects.toThrow()
    expect(read).toHaveBeenCalledExactlyOnceWith(publicId, { signal: request.signal })
  })

  it('draws at most 200 characters of a map\'s name, and none of half a character', async () => {
    const { loadMapShare } = await import('./adapters/map')
    const data = structuredClone(publicRead.data)
    data.title = 'Untitled map'
    data.snapshot.state.mapName = '🗺️ harta '.repeat(5000)
    read.mockResolvedValue(data)
    const title = (await loadMapShare({ params: { publicId }, signal: request.signal }))!.title
    expect([...title].length).toBe(200)
    expect(title).not.toMatch(/\p{Cs}/u)
  })

  it('draws public values and rechecks visibility even after a successful render', async () => {
    const data = structuredClone(publicRead.data)
    const state = data.snapshot.state
    state.series = state.series.filter(s => s.id === 'expenses')
    state.groupWorkspaces = []
    state.activeGroupWorkspaceId = ''
    state.activeBinPresetId = ''
    read.mockResolvedValueOnce(data).mockRejectedValueOnce(new AdvancedMapAnalyticsApiError('Requested map resource was not found.', 404)).mockRejectedValueOnce(new Error('API down'))
    const fallback = await (await staticImage(request)).arrayBuffer()
    const result = await handleMapShareImage(request, publicId)
    expect(result.headers.get('cache-control')).toBe('no-store')
    const bytes = await result.arrayBuffer()
    expect(bytes.byteLength).toBeGreaterThan(50000)
    expect(bytes.byteLength).not.toBe(fallback.byteLength)
    expect(new DataView(bytes).getUint32(16)).toBe(1200)
    expect(new DataView(bytes).getUint32(20)).toBe(630)
    const hidden = await handleMapShareImage(request, publicId)
    expect(read).toHaveBeenCalledTimes(2)
    expect(hidden.status).toBe(200)
    expect(await hidden.arrayBuffer()).toEqual(fallback)
    // Unread, and not unpublished: the same card, but to be asked again.
    const unread = await handleMapShareImage(request, publicId)
    expect(unread.status).toBe(503)
    expect(await unread.arrayBuffer()).toEqual(fallback)
  })

  it('prepares two maps at a time, and a burst of maps leaves the other cards their places', async () => {
    const answers: (() => void)[] = []
    read.mockImplementation(() => new Promise((_, reject) => { answers.push(() => reject(new AdvancedMapAnalyticsApiError('Requested map resource was not found.', 404))) }))
    const maps = Array.from({ length: 20 }, (_, n) => handleMapShareImage(request, `burst${1000000 + n}`))
    await vi.waitFor(() => expect(read).toHaveBeenCalledTimes(2))
    const company = await handleCompanyShareImageRequest(new Request('https://example.test/companies/12345678/share-image.png'), '12345678', async () => ({
      source: 'ANAF', name: 'Fabrica de Hărți SA', figure: '1', unit: 'milion de lei', line: 'cifră de afaceri în 2025', columns: [],
    }))
    expect([company.status, (await company.arrayBuffer()).byteLength === (await (await staticImage(request)).arrayBuffer()).byteLength]).toEqual([200, false])
    expect(read).toHaveBeenCalledTimes(2)
    // The last of the twenty was refused at once; the others are still in the queue.
    expect((await maps[19]!).status).toBe(503)
    const over = setInterval(() => { for (const answer of answers.splice(0)) answer() }, 5)
    expect((await Promise.all(maps)).filter(({ status }) => status === 200).length).toBe(15)
    clearInterval(over)
  })
})
