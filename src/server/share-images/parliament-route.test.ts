import { readFile } from 'node:fs/promises'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { SHARE_IMAGE_VERSIONS } from '@/lib/share-image-version'
import { handleBillShareImageRequest, handleVoteShareImageRequest } from './parliament-route'
import { shareImages } from './service'
import type { BillShareModel } from './templates/bill'
import type { VoteShareModel } from './templates/vote'

const VOTE: VoteShareModel = { source: 'cdep.ro', who: 'Vot final în Senat, 2 martie 2026', shortWho: 'Vot final în Senat, 2 mar. 2026', subjects: ['Modificarea Codului exemplelor'], outcome: null, parts: [{ id: 'for', count: 90, label: 'pentru' }, { id: 'against', count: 3, label: 'împotrivă' }] }
const BILL: BillShareModel = { source: 'cdep.ro, senat.ro', who: 'Proiect de lege, PL-x 1/2026', subjects: ['Modificarea Codului exemplelor'], status: 'La Senat', line: 'în comisii', path: [{ name: 'Senat', state: 'here', words: 'acum aici' }, { name: 'Camera', state: 'ahead', words: 'urmează' }, { name: 'Lege', state: 'ahead', words: 'încă nu' }] }
const GUID = '2AC78D15-0DB4-4216-BDF5-67F367420338'
const bytesOf = async (response: Response) => Buffer.from(await response.arrayBuffer())
const sectionCard = () => readFile('public/assets/images/share/parliament-ro.png')

describe('the pictures of a vote and of a bill', () => {
  afterEach(() => vi.restoreAllMocks())

  it('give the section\'s card without a read for an address no page has', async () => {
    const serve = vi.spyOn(shareImages, 'serve')
    const [vote, bill] = [vi.fn(async () => VOTE), vi.fn(async () => BILL)]
    for (const [chamber, voteId] of [['camera', '35923'], ['camera', 'cdep:0'], ['camera', 'cdep:35923x'], ['camera', `senat:${GUID}`], ['senat', 'cdep:35923'], ['senat', 'senat:1'], ['comun', 'cdep:35923'], ['camera', '']] as const) {
      const response = await handleVoteShareImageRequest(new Request('https://example.test/x/share-image.png'), chamber, voteId, vote)
      expect((await bytesOf(response)).equals(await sectionCard()), `${chamber} ${voteId}`).toBe(true)
    }
    for (const billId of ['0', '012', '1'.repeat(11), 'senat:442', 'senat:0-2025', 'cdep:1', '../1', '']) {
      const response = await handleBillShareImageRequest(new Request('https://example.test/x/share-image.png'), billId, bill)
      expect((await bytesOf(response)).equals(await sectionCard()), billId).toBe(true)
    }
    expect([serve, vote, bill].map((call) => call.mock.calls.length)).toEqual([0, 0, 0])
  })

  it('read the record in the language of the address, and are kept for a day, a bill for an hour', async () => {
    const [vote, bill] = [vi.fn(async () => VOTE), vi.fn(async () => BILL)]
    const drawn = await handleVoteShareImageRequest(new Request(`https://example.test/x/share-image.png?lang=en&iv=${SHARE_IMAGE_VERSIONS.vote}`), 'senat', `senat:${GUID}`, vote)
    expect([drawn.status, drawn.headers.get('cdn-cache-control')]).toEqual([200, expect.stringContaining('max-age=86400')])
    expect(vote).toHaveBeenCalledWith({ params: { chamber: 'senat', voteId: `senat:${GUID}` }, locale: 'en', signal: expect.anything() })
    const way = await handleBillShareImageRequest(new Request('https://example.test/x/share-image.png'), 'senat:442-2025', bill)
    // A vote does not change; an old picture of a bill is served for an hour more, never for a day.
    expect(drawn.headers.get('cache-control')).toContain('stale-while-revalidate=86400')
    expect([way.status, way.headers.get('cdn-cache-control'), way.headers.get('cache-control')]).toEqual([200, 'max-age=3600, stale-while-revalidate=3600', 'public, max-age=3600, s-maxage=3600, stale-while-revalidate=3600'])
    expect(bill).toHaveBeenCalledWith({ params: { billId: 'senat:442-2025' }, locale: 'ro', signal: expect.anything() })
    for (const response of [drawn, way]) expect((await bytesOf(response)).equals(await sectionCard())).toBe(false)
  })

  it('give the section\'s card for a record without a picture of its own, and a 503 for a failed read', async () => {
    const none = await handleVoteShareImageRequest(new Request('https://example.test/x/share-image.png'), 'camera', 'cdep:7', async () => null)
    expect([none.status, none.headers.get('cache-control'), (await bytesOf(none)).equals(await sectionCard())]).toEqual([200, 'no-store', true])
    const failed = await handleBillShareImageRequest(new Request('https://example.test/x/share-image.png'), '7', async () => { throw new Error('no answer') })
    expect([failed.status, failed.headers.get('cache-control')]).toEqual([503, 'no-store'])
  })
})
