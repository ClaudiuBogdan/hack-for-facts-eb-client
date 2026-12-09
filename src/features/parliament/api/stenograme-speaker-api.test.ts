import { beforeEach, describe, expect, it, vi } from 'vitest'

const graphqlQuery = vi.fn()
vi.mock('@/lib/graphql/graphql-client', () => ({ graphqlQuery: (...args: unknown[]) => graphqlQuery(...args) as unknown }))

const { fetchStenogramePerson, searchStenogrameSpeakers } = await import('./stenograme-speaker-api')

beforeEach(() => {
  graphqlQuery.mockReset()
})

describe('the speaker across legislatures', () => {
  it('finds people with no legislature bound, then reads their mandates in one request', async () => {
    graphqlQuery
      .mockResolvedValueOnce({
        parliamentResolveFilter: [
          { value: '27195', label: 'Iliescu Ion' },
          { value: '27371', label: 'Iliescu Ion' },
          { value: '27195', label: 'Iliescu Ion' },
        ],
      })
      .mockResolvedValueOnce({
        p0: { personId: '27195', canonicalName: 'Iliescu Ion', mandates: [{ mandateKey: '1:2004:1', chamber: 'senat', legislature: '2004' }] },
        p1: null,
      })
    const people = await searchStenogrameSpeakers('Iliescu')
    const [searchCall, mandatesCall] = graphqlQuery.mock.calls
    expect(searchCall?.[0]).toContain('parliamentResolveFilter(dim: person, q: $q)')
    expect(searchCall?.[0]).not.toContain('legislature')
    // One alias per person found, each a variable: no id is written into the query text.
    expect(mandatesCall?.[0]).toContain('p1: parliamentPerson(personId: $p1)')
    expect(mandatesCall?.[1]).toEqual({ p0: '27195', p1: '27371' })
    // A person the second read did not return is left out.
    expect(people).toEqual([{ personId: '27195', name: 'Iliescu Ion', mandates: [{ mandateKey: '1:2004:1', chamber: 'senat', legislature: '2004' }] }])
  })

  it('asks nothing more when nobody is found', async () => {
    graphqlQuery.mockResolvedValueOnce({ parliamentResolveFilter: [] })
    await expect(searchStenogrameSpeakers('zzz')).resolves.toEqual([])
    expect(graphqlQuery).toHaveBeenCalledTimes(1)
  })

  it('reads one person, or null for an id the API does not know', async () => {
    graphqlQuery.mockResolvedValueOnce({
      parliamentPerson: { personId: '29283', canonicalName: ' Ponta Victor-Viorel ', mandates: [{ mandateKey: '2:2024:248', chamber: null, legislature: null }] },
    })
    await expect(fetchStenogramePerson('29283')).resolves.toEqual({
      personId: '29283',
      name: 'Ponta Victor-Viorel',
      mandates: [{ mandateKey: '2:2024:248', chamber: undefined, legislature: undefined }],
    })
    graphqlQuery.mockResolvedValueOnce({ parliamentPerson: null })
    await expect(fetchStenogramePerson('1')).resolves.toBeNull()
  })
})
