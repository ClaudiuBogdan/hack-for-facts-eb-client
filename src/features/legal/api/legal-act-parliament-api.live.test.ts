import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/graphql/graphql-client', () => ({ graphqlQuery: vi.fn() }))

import { graphqlQuery } from '@/lib/graphql/graphql-client'
import { fetchLegalActParliamentLive } from './legal-act-parliament-api.live'

const graphqlQueryMock = vi.mocked(graphqlQuery)
const respond = (lineage: unknown) => graphqlQueryMock.mockResolvedValue({ parliamentActLineage: lineage } as never)

// Legea nr. 2/2026 as the dev API answers it (22 December 2026): the bill in both chambers' views, each vote twice.
const CAMERA = { billKey: '22591', isCanonical: true, canonicalBillKey: null, title: 'Proiect de Lege privind plata pensiilor private', plxNumber: '320', plxYear: 2025, senateNumber: 'L214', senateYear: 2025 }
const SENATE = { billKey: 'senat:214-2025', isCanonical: false, canonicalBillKey: '22591', title: 'Proiect de lege privind plata pensiilor private', plxNumber: null, plxYear: null, senateNumber: '214', senateYear: 2025 }
const vote = (over: Record<string, unknown> = {}) => ({ voteKey: 'cdep:35779', chamber: 'camera_deputatilor', voteDate: '2025-10-15', role: 'final_adoption', tally: { pentru: 178, impotriva: 64, abtinere: 22, nuAVotat: 31 }, ...over })

describe('fetchLegalActParliamentLive', () => {
  beforeEach(() => {
    graphqlQueryMock.mockReset()
  })

  it('is nothing for an act with no bill', async () => {
    respond(null)
    expect(await fetchLegalActParliamentLive('147765')).toBeNull()
    respond({ bills: [], votes: [] })
    expect(await fetchLegalActParliamentLive('147765')).toBeNull()
  })

  it('folds the two chambers’ views of a bill into one, with each number once', async () => {
    respond({ bills: [CAMERA, SENATE], votes: [] })
    expect((await fetchLegalActParliamentLive('167442'))?.bills).toEqual([{ billKey: '22591', title: CAMERA.title, numbers: ['PL-x 320/2025', 'L214/2025'] }])
  })

  it('keeps a view whose main bill did not come, and every bill of a law made from several', async () => {
    respond({ bills: [SENATE], votes: [] })
    expect((await fetchLegalActParliamentLive('1'))?.bills.map((bill) => bill.billKey)).toEqual(['senat:214-2025'])
    const old = (n: string) => ({ ...SENATE, billKey: `senat:${n}-1995`, isCanonical: true, canonicalBillKey: null, senateNumber: n, senateYear: 1995 })
    respond({ bills: [old('71'), old('77'), old('84')], votes: [] })
    expect((await fetchLegalActParliamentLive('200528'))?.bills.map((bill) => bill.numbers)).toEqual([['L71/1995'], ['L77/1995'], ['L84/1995']])
  })

  it('lists each vote once, oldest first, a vote with no date last', async () => {
    respond({ bills: [CAMERA, SENATE], votes: [vote(), vote(), vote({ voteKey: 'cdep:1', voteDate: null }), vote({ voteKey: 'senat:A', chamber: 'senat', voteDate: '2025-09-29' }), vote({ voteKey: 'cdep:2', chamber: 'comun', voteDate: '2025-12-23' })] })
    expect((await fetchLegalActParliamentLive('167442'))?.votes.map((one) => [one.voteKey, one.chamber])).toEqual([['senat:A', 'senat'], ['cdep:35779', 'camera'], ['cdep:2', 'comun'], ['cdep:1', 'camera']])
  })

  /** The motion of one vote, given its role, its own subject and the bill's title. */
  const motionOf = async (role: string, voteSubject: string | null, title: string | null = CAMERA.title) => {
    respond({ bills: [{ ...CAMERA, title, voteLinks: [{ voteKey: 'cdep:35779', vote: { voteSubject } }] }], votes: [vote({ role })] })
    return (await fetchLegalActParliamentLive('1'))?.votes.map((one) => one.motion)
  }

  it('calls a vote one to reject only when its own subject says so: the role alone has been wrong', async () => {
    expect(await motionOf('final_rejection', 'Raport de respingere')).toEqual(['rejection'])
    expect(await motionOf('final_rejection', 'Vot final (respingere)')).toEqual(['rejection'])
    expect(await motionOf('final_rejection', null)).toEqual(['unclear'])
    // cdep:18768: 184 to 0 for the bill, under a role read off the other chamber's rejection.
    expect(await motionOf('final_rejection', 'Vot final adoptare')).toEqual(['unclear'])
    // Rejecting the President's request to look again is a vote for the law.
    expect(await motionOf('final_rejection', 'Raport de respingere a cererii de reexaminare')).toEqual(['unclear'])
    expect(await motionOf('final_rejection', 'Respingerea reexaminării')).toEqual(['unclear'])
  })

  it('does not say what it meant on a bill that itself rejects an ordinance, nor on one with no title', async () => {
    expect(await motionOf('final_rejection', 'Raport de respingere', 'Proiect de Lege privind respingerea Ordonanţei de urgenţã a Guvernului nr. 7/2008')).toEqual(['unclear'])
    expect(await motionOf('final_rejection', 'Raport de respingere', null)).toEqual(['unclear'])
  })

  it('leaves out a vote that is not on the bill, whatever its role says', async () => {
    expect(await motionOf('final_adoption', 'Vot final')).toEqual(['adoption'])
    expect(await motionOf('final_adoption', null)).toEqual(['adoption'])
    // Legea nr. 263/2010: an amendment's vote with the role of a final one.
    expect(await motionOf('final_adoption', 'Anexa 2 pct. 51 - amendament respins')).toEqual([])
    expect(await motionOf('final_rejection', 'Anexa 2 pct. 51 - amendament respins')).toEqual([])
    expect(await motionOf('amendment', 'Amendament')).toEqual([])
  })

  it('keeps a final vote whose subject and role disagree, without a meaning: we do have a vote', async () => {
    expect(await motionOf('final_adoption', 'Raport de respingere')).toEqual(['unclear'])
    expect(await motionOf('final_adoption', 'Proiect de Lege privind respingerea Ordonanţei de urgenţã a Guvernului nr. 7/2008')).toEqual(['unclear'])
  })

  it('takes neither side when the two views of the bill disagree on a vote', async () => {
    const links = { voteLinks: [{ voteKey: 'cdep:35779', vote: { voteSubject: 'Raport de respingere' } }] }
    respond({ bills: [{ ...CAMERA, ...links }, { ...SENATE, ...links }], votes: [vote({ role: 'final_adoption' }), vote({ role: 'final_rejection' })] })
    expect((await fetchLegalActParliamentLive('1'))?.votes.map((one) => one.motion)).toEqual(['unclear'])
  })

  it('names a bill with no title by the other view’s, then by its number, and prints no number without its year', async () => {
    respond({ bills: [{ ...CAMERA, title: null }, SENATE], votes: [] })
    expect((await fetchLegalActParliamentLive('1'))?.bills[0]?.title).toBe(SENATE.title)
    respond({ bills: [{ ...CAMERA, title: null, senateYear: null }], votes: [] })
    expect((await fetchLegalActParliamentLive('1'))?.bills[0]).toEqual({ billKey: '22591', title: 'PL-x 320/2025', numbers: ['PL-x 320/2025'] })
  })

  it('gives no figures when the counts are not published, never zeros', async () => {
    respond({ bills: [CAMERA], votes: [vote({ tally: null }), vote({ voteKey: 'cdep:3', tally: { pentru: null, impotriva: null, abtinere: null, nuAVotat: null } }), vote({ voteKey: 'cdep:4', tally: { pentru: 0, impotriva: 0, abtinere: 0, nuAVotat: 0 } })] })
    expect((await fetchLegalActParliamentLive('1'))?.votes.map((one) => one.tally)).toEqual([null, null, null])
  })
})
