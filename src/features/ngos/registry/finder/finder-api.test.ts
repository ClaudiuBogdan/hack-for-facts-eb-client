import { beforeEach, describe, expect, it, vi } from 'vitest'
import { GraphQLRequestError } from '@/lib/graphql/graphql-client'
import { fetchFinderAccess } from './finder-access'
import { checkCodes, fetchFinderCsv, fetchFinderPage, isFinderRefusal } from './finder-api'
import { finderPage, finderRow } from './test/fixtures'

vi.mock('@/config/env', () => ({ getApiBaseUrl: () => 'https://api.example.com', isNgoFinderAvailable: () => true, env: {} }))
const graphqlQuery = vi.hoisted(() => vi.fn())
vi.mock('@/lib/graphql/graphql-client', async (importOriginal) => ({ ...(await importOriginal<object>()), graphqlQuery }))
const fetchApi = vi.hoisted(() => vi.fn())
vi.mock('@/lib/api/request-credentials', async (importOriginal) => ({ ...(await importOriginal<object>()), fetchApi }))

const SELECTION = { filter: { countyCode: { eq: 'CJ' } }, includeNeighbours: true }

beforeEach(() => {
  graphqlQuery.mockReset()
  fetchApi.mockReset()
})

describe('the finder’s access', () => {
  it('is granted by the API’s true alone', async () => {
    for (const answer of [true, false, null, 'true', undefined]) {
      graphqlQuery.mockResolvedValueOnce({ ngoFinderAccess: answer })
      expect(await fetchFinderAccess()).toBe(answer === true)
    }
    expect(graphqlQuery.mock.lastCall?.[2]).toMatchObject({ auth: 'gated' })
  })
})

describe('the finder’s list', () => {
  it('asks for the counts with the first page only, always with the visitor’s sign-in', async () => {
    graphqlQuery.mockResolvedValue({ ngoFinder: finderPage([finderRow()]) })
    await fetchFinderPage(SELECTION, { first: 100, after: null })
    await fetchFinderPage(SELECTION, { first: 100, after: 'c1' })
    expect(graphqlQuery.mock.calls.map((call) => call[1])).toEqual([
      { ...SELECTION, first: 100, after: null, withCounts: true },
      { ...SELECTION, first: 100, after: 'c1', withCounts: false },
    ])
    expect(graphqlQuery.mock.calls.every((call) => call[2].auth === 'gated')).toBe(true)
  })

  it('reads a word it does not know as unknown, and the rest of the list as it is', async () => {
    const row = finderRow()
    graphqlQuery.mockResolvedValue({ ngoFinder: finderPage([{ ...row, activity: 'dormant' as never, signals: [{ ...row.signals[0]!, value: 'renamed' as never }] }, finderRow({ id: 'g2' })]) })
    const page = await fetchFinderPage(SELECTION, { first: 100, after: null })
    expect(page.edges.map((edge) => edge.node.activity)).toEqual([null, 'active'])
    expect(page.edges[0]?.node.signals[0]?.value).toBeNull()
  })

  it('knows a refusal by its code', () => {
    const refused = new GraphQLRequestError('Requires a permission.', { graphQLErrors: [{ message: 'Requires a permission.', extensions: { code: 'FORBIDDEN' } }] })
    expect(isFinderRefusal(refused)).toBe(true)
    expect(isFinderRefusal(new GraphQLRequestError('Unavailable', { status: 503 }))).toBe(false)
  })
})

describe('the check of a list', () => {
  it('sends the codes as variables alone, and reads which are not in the finder', async () => {
    graphqlQuery.mockResolvedValue({ ngoFinderListCheck: { matched: 1, notFound: [1] } })
    expect(await checkCodes(['4305857', '4485391'], new AbortController().signal)).toEqual(new Set([1]))
    const [query, variables, options] = graphqlQuery.mock.lastCall!
    expect(query).not.toContain('4305857')
    expect(variables).toEqual({ codes: ['4305857', '4485391'] })
    expect(options).toMatchObject({ operationName: 'NgoFinderListCheck', auth: 'gated' })
  })
})

describe('the finder’s file', () => {
  it('is asked for with the list’s own selection, signed in, and keeps the API’s name', async () => {
    fetchApi.mockResolvedValue(new Response('a;b', { headers: { 'Content-Disposition': 'attachment; filename="ong-registru-2026-09-20.csv"' } }))
    const file = await fetchFinderCsv(SELECTION, { includeNotes: false })
    expect(file.filename).toBe('ong-registru-2026-09-20.csv')
    const [url, init, authenticate] = fetchApi.mock.lastCall!
    expect(url).toMatch(/\/api\/v1\/ngos\/finder\/export$/u)
    expect(init.method).toBe('POST')
    expect(JSON.parse(init.body)).toEqual(SELECTION)
    expect(authenticate).toEqual({ required: true })
  })

  it('sends the own list’s labels with a file, for its column', async () => {
    fetchApi.mockResolvedValue(new Response('a;b'))
    const ownList = [['4305857'], ['4485391']]
    await fetchFinderCsv({ ...SELECTION, ownList }, { includeNotes: false, ownListLabels: ['Membru', 'în listă'] })
    expect(JSON.parse(fetchApi.mock.lastCall![1].body)).toEqual({ ...SELECTION, ownList, ownListLabels: ['Membru', 'în listă'] })
  })

  it('asks for the notes in the file only when they are wanted', async () => {
    fetchApi.mockResolvedValue(new Response('a;b'))
    await fetchFinderCsv(SELECTION, { includeNotes: true })
    expect(JSON.parse(fetchApi.mock.lastCall![1].body)).toEqual({ ...SELECTION, includeNotes: true })
  })

  it.each([
    [403, { error: 'FORBIDDEN' }, { kind: 'refused' }],
    [413, { error: 'TOO_MANY_ROWS', rowCount: 61_000, limit: 50_000 }, { kind: 'too-many', rowCount: 61_000, limit: 50_000 }],
    [413, null, { kind: 'too-many', rowCount: null, limit: null }],
    [429, {}, { kind: 'busy' }],
    [503, { error: 'SERVICE_UNAVAILABLE' }, { kind: 'failed' }],
  ])('says why there is none on a %s', async (status, body, problem) => {
    fetchApi.mockResolvedValue(new Response(JSON.stringify(body), { status }))
    await expect(fetchFinderCsv(SELECTION, { includeNotes: false })).rejects.toMatchObject({ problem })
  })
})
