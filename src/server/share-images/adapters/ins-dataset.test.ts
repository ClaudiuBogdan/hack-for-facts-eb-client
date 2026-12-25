import { beforeEach, expect, it, vi } from 'vitest'
import { GraphQLRequestError } from '@/lib/graphql/graphql-client'
import type { InsSetCard } from '../templates/ins-dataset'

const { fetchDatasetTier0, resolveDatasetSeries, insShareView, insSetCard } = vi.hoisted(() => ({ fetchDatasetTier0: vi.fn(), resolveDatasetSeries: vi.fn(), insShareView: vi.fn(), insSetCard: vi.fn() }))
vi.mock('./ins-set-card', () => ({ insSetCard }))
vi.mock('@/features/statistics/api/dataset-detail-api', () => ({ fetchDatasetTier0 }))
vi.mock('@/features/statistics/lib/detail-series-resolution', () => ({ resolveDatasetSeries }))
vi.mock('@/features/statistics/lib/ins-share-view', () => ({ insShareView }))
vi.mock('@/features/statistics/lib/dataset-status', () => ({ getDatasetDataStatus: () => 'available' }))

const { loadInsDatasetShare } = await import('./ins-dataset')
const load = (v: string | null = null) => loadInsDatasetShare({ params: { code: 'POP107D', search: {}, v }, locale: 'ro', signal: new AbortController().signal })
/** An invented set with an invented figure. */
const CARD: InsSetCard = { source: 'INS, EXEMPLU', who: 'România', title: 'Exemple', figure: '1', unit: '', when: 'în 2025', against: null, notes: [], columns: [], first: null }

beforeEach(() => {
  fetchDatasetTier0.mockReset().mockResolvedValue({ dataset: { code: 'POP107D' }, latest: null })
  resolveDatasetSeries.mockReset().mockResolvedValue({ series: { observations: [] } })
  insShareView.mockReset().mockReturnValue({ updated: '2026-04-02', state: { kind: 'series', latest: { period: '2025' } } })
  insSetCard.mockReset().mockReturnValue(CARD)
})

it('is current only for the source update that the address names: any other picture is drawn and not kept', async () => {
  expect(await load('2026-04-02')).toEqual({ card: CARD, current: true })
  expect(await load('2026-01-01')).toEqual({ card: CARD, current: false })
  expect(await load()).toEqual({ card: CARD, current: false })
})

it('has nothing to draw where no one figure stands for the set, or its title does not stand whole on the card', async () => {
  insSetCard.mockReturnValueOnce(null)
  expect(await load()).toBeNull()
  insSetCard.mockReturnValueOnce({ ...CARD, title: 'Exemple foarte lungi '.repeat(14).trim() })
  expect(await load()).toBeNull()
})

it('has nothing to draw for an address that names a place INS does not know: the API refuses it, now and always', async () => {
  const refused = () => new GraphQLRequestError('entity selectors must identify exactly one INS territory', { graphQLErrors: [{ message: 'refused', extensions: { code: 'INVALID_INPUT' } }] })
  fetchDatasetTier0.mockRejectedValueOnce(refused())
  expect(await load()).toBeNull()
  resolveDatasetSeries.mockRejectedValueOnce(refused())
  expect(await load()).toBeNull()
})

it('passes a refused place on to the series resolution, which then reads nothing', async () => {
  fetchDatasetTier0.mockResolvedValueOnce({ dataset: { code: 'POP107D' }, latest: null, territoryRefused: true })
  await load()
  expect(resolveDatasetSeries).toHaveBeenCalledWith(expect.objectContaining({ territoryRefused: true }))
})

it('has nothing to draw for a set the API does not have, and for an address the page refuses', async () => {
  fetchDatasetTier0.mockResolvedValueOnce({ dataset: null, latest: null })
  await expect(load()).resolves.toBeNull()
  insShareView.mockReturnValueOnce(null)
  await expect(load()).resolves.toBeNull()
})

it('fails when the set or its series cannot be read: no answer about the set', async () => {
  fetchDatasetTier0.mockRejectedValueOnce(new Error('API down'))
  await expect(load()).rejects.toThrow('API down')
  resolveDatasetSeries.mockRejectedValueOnce(new Error('series down'))
  await expect(load()).rejects.toThrow('series down')
})
