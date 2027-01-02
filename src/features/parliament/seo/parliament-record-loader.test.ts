import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { QueryClient } from '@tanstack/react-query'
import { isNotFound, isRedirect } from '@tanstack/react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { ParliamentBillDetail, ParliamentGroup, ParliamentVoteDetail, ParliamentMember, ParliamentStenogramTranscript } from '@/schemas/parliament'
import { ParliamentStenogramFailureError } from '../lib/parliament-stenogram-error'
import { buildParliamentRecordHead, type ParliamentRecordFacts } from './parliament-head'

const state = vi.hoisted(() => ({ server: true, deadlineMs: 0 }))
vi.mock('@/lib/ssr/loader-blocking', () => ({ shouldBlockLoaderForSsr: () => state.server }))
const markResponseDegraded = vi.hoisted(() => vi.fn(async () => undefined))
vi.mock('@/lib/ssr/page-response', () => ({ markResponseDegraded }))
vi.mock('@/features/entities/page-core/bootstrap/entity-page-ssr-deadline', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/features/entities/page-core/bootstrap/entity-page-ssr-deadline')>()),
  createEntityPageSsrDeadline: () => (state.deadlineMs > 0 ? { deadlineMs: state.deadlineMs, startedAt: Date.now(), now: Date.now } : undefined),
}))
const api = vi.hoisted(() => ({
  fetchParliamentBillDetail: vi.fn(),
  fetchParliamentGroup: vi.fn(),
  fetchParliamentMember: vi.fn(),
  fetchParliamentTranscript: vi.fn(),
  fetchParliamentSpeechContext: vi.fn(),
  fetchParliamentSpeechDetail: vi.fn(),
}))
vi.mock('../api/parliament-api', async (importOriginal) => ({ ...(await importOriginal<Record<string, unknown>>()), ...api }))

const { groupFacts, loadBillPage, loadGroupPage, loadMemberPage, loadSittingPage, loadSpeechPage, memberFacts, sittingFacts } = await import('./parliament-record-loader')
const { parliamentBillQuery, parliamentTranscriptQuery } = await import('../hooks/parliament-record-queries')

const BILL = {
  billId: '23604',
  number: 'PL-x 690/2026',
  title: 'Proiect de Lege pentru aprobarea OUG nr.40/2026',
  longTitle: 'Proiect de Lege pentru aprobarea Ordonanţei de urgenţă a Guvernului nr.40/2026',
  objectOfRegulation: 'Stabilirea unor măsuri la nivelul administraţiei publice centrale.',
  currentStageLabel: 'adoptat',
  billType: 'guvern',
  originatingChamber: 'camera',
} as unknown as ParliamentBillDetail

const headOf = (facts: ParliamentRecordFacts, locale: 'ro' | 'en' = 'ro') => {
  const { meta } = buildParliamentRecordHead({ facts, siteUrl: 'https://transparenta.eu', locale })
  return { title: meta.find((tag) => 'title' in tag)?.title ?? '', description: meta.find((tag) => tag.name === 'description')?.content ?? '' }
}

function thrownBy(run: () => Promise<unknown>): Promise<unknown> {
  return run().then(
    () => undefined,
    (error: unknown) => error,
  )
}

beforeEach(() => {
  state.server = true
  state.deadlineMs = 0
  markResponseDegraded.mockClear()
  for (const fn of Object.values(api)) fn.mockReset()
})

describe('a parliament record page on the server', () => {
  it('seeds the record under the page hook’s key and hands the head its facts', async () => {
    api.fetchParliamentBillDetail.mockResolvedValue(BILL)
    const client = new QueryClient()
    const load = await loadBillPage(client, '23604')
    expect(client.getQueryData(parliamentBillQuery('23604').queryKey)).toBe(BILL)
    expect(load).toEqual({
      status: 'found',
      facts: {
        kind: 'bill',
        path: '/parlament/proiecte/23604',
        number: 'PL-x 690/2026',
        title: 'Proiect de Lege pentru aprobarea Ordonanţei de urgenţă a Guvernului nr.40/2026',
        summary: 'Stabilirea unor măsuri la nivelul administraţiei publice centrale.',
        status: 'adoptat',
        chamber: 'camera',
      },
    })
    expect(markResponseDegraded).not.toHaveBeenCalled()
  })

  it('answers a record the API does not have with a real not-found', async () => {
    api.fetchParliamentBillDetail.mockResolvedValue(null)
    expect(isNotFound(await thrownBy(() => loadBillPage(new QueryClient(), '99999999')))).toBe(true)
  })

  it('serves a failed read as a degraded shell, never as a not-found', async () => {
    api.fetchParliamentBillDetail.mockRejectedValue(new Error('socket hang up'))
    expect(await loadBillPage(new QueryClient(), '23604')).toEqual({ status: 'degraded' })
    expect(markResponseDegraded).toHaveBeenCalledTimes(1)
  })

  it('serves a read past the SSR deadline as a degraded shell', async () => {
    state.deadlineMs = 20
    api.fetchParliamentBillDetail.mockImplementation(() => new Promise((resolve) => setTimeout(() => resolve(BILL), 200)))
    expect(await loadBillPage(new QueryClient(), '23604')).toEqual({ status: 'degraded' })
    expect(markResponseDegraded).toHaveBeenCalledTimes(1)
  })
})

describe('a parliament record page in the browser', () => {
  it('starts the read and returns at once', async () => {
    state.server = false
    api.fetchParliamentBillDetail.mockImplementation(() => new Promise(() => undefined))
    expect(await loadBillPage(new QueryClient(), '23604')).toEqual({ status: 'client' })
    expect(api.fetchParliamentBillDetail).toHaveBeenCalledWith('23604')
  })

  it('names the page from a record already in the cache', async () => {
    state.server = false
    const client = new QueryClient()
    client.setQueryData(parliamentBillQuery('23604').queryKey, BILL)
    expect(await loadBillPage(client, '23604')).toMatchObject({ status: 'found', facts: { path: '/parlament/proiecte/23604' } })
    expect(api.fetchParliamentBillDetail).not.toHaveBeenCalled()
  })
})

describe('a bill stored under both chambers’ keys', () => {
  it('names the canonical bill from its Senate twin, so the two views share one canonical', async () => {
    const { billFacts } = await import('./parliament-record-loader')
    const twin = { ...BILL, billId: 'senat:1-1998', number: 'L 1/1998', canonicalBillId: '464' } as unknown as ParliamentBillDetail
    expect(billFacts(twin).path).toBe('/parlament/proiecte/464')
    expect(billFacts(BILL).path).toBe('/parlament/proiecte/23604')
  })
})

describe('a member', () => {
  it('is addressed as the router writes its key, with its term', () => {
    const member = { memberId: '2:2024:302', firstName: 'Ana', lastName: 'Popescu', chamber: 'senat', groupName: 'PNL', judetName: 'Cluj', mandateStart: '2024-12-20', mandateEnd: '2028-12-20' } as ParliamentMember
    expect(memberFacts(member)).toEqual({ kind: 'member', path: '/parlament/membri/2%3A2024%3A302', name: 'Ana Popescu', chamber: 'senat', group: 'PNL', county: 'Cluj', term: '2024–2028' })
  })

  it('takes the term from the mandate key when the record has no mandate dates (Codex review)', () => {
    const member = { memberId: '2:2020:12', firstName: 'Ion', lastName: 'Ionescu', chamber: 'camera', groupName: 'PSD', judetName: 'Iași' } as ParliamentMember
    expect(memberFacts(member)).toMatchObject({ term: '2020' })
  })

  it('reads through the shared loader', async () => {
    api.fetchParliamentMember.mockResolvedValue(null)
    expect(isNotFound(await thrownBy(() => loadMemberPage(new QueryClient(), '2:2024:999')))).toBe(true)
  })
})

describe('a group', () => {
  const GROUP = { groupId: 'minoritati-camera_deputatilor', name: 'Minoritati', chamber: 'camera', memberCount: 18 } as ParliamentGroup

  it('is described without its count of mandates, which holds the ended ones too', () => {
    for (const locale of ['ro', 'en'] as const) {
      const { description } = headOf(groupFacts(GROUP), locale)
      expect(description).toContain('Minoritati, Camera Deputaților. ')
      expect(description).not.toContain('18')
    }
  })

  it.each(['nu-exista', 'psd', 'AUR', '-senat', 'psd-parlament', 'psd--senat', 'psd senat', 'PSD-senat'])('is a 404 for %s, which is no group’s identifier, and nothing is asked', async (groupId) => {
    for (const server of [true, false]) {
      state.server = server
      expect(isNotFound(await thrownBy(() => loadGroupPage(new QueryClient(), groupId)))).toBe(true)
    }
    expect(api.fetchParliamentGroup).not.toHaveBeenCalled()
  })

  it.each(['psdr-camera_deputatilor', 'sos-ro-senat', 'neafiliati-senat', 'pnl-camera'])('is read as not listed for %s, a group’s identifier that the term does not have', async (groupId) => {
    api.fetchParliamentGroup.mockResolvedValue(null)
    expect(await loadGroupPage(new QueryClient(), groupId, '2016')).toEqual({ status: 'unlisted' })
    expect(api.fetchParliamentGroup).toHaveBeenCalledWith(groupId, '2016')
  })

  it('names the page where it is listed', async () => {
    api.fetchParliamentGroup.mockResolvedValue(GROUP)
    expect(await loadGroupPage(new QueryClient(), GROUP.groupId)).toMatchObject({ status: 'found', facts: { path: '/parlament/grupuri/minoritati-camera_deputatilor', name: 'Minoritati' } })
  })
})

describe('a sitting', () => {
  const failure = (kind: 'not_found' | 'transcript_unavailable' | 'transport') => new ParliamentStenogramFailureError({ kind, message: kind, retryable: kind === 'transport' })

  it('is indexed under its own key when transcribed, and seeded for the reader', async () => {
    // The page's own figures: three turns, two people (a minister printed twice is one speaker).
    const turn = (speechKey: string, speakerName: string, mandateKey?: string) => ({ kind: 'SPEECH', speechKey, speakerName, ...(mandateKey ? { mandateKey } : {}) })
    const transcript = {
      session: { sessionKey: 'cdep:8980', chamber: 'camera_deputatilor', title: 'Sittings of the Chamber of Deputies of February 25, 2026', sessionDate: '2026-02-25', speechCount: 3, speakerCount: 3, availability: 'COMPLETE' },
      segments: [turn('a', 'Ana Pop', '2:2024:1'), turn('b', 'Alexandru Nazare'), turn('c', 'Alexandru Nazare – ministrul finanțelor')],
    } as unknown as ParliamentStenogramTranscript
    api.fetchParliamentTranscript.mockResolvedValue(transcript)
    const client = new QueryClient()
    expect(await loadSittingPage(client, 'cdep:8980')).toMatchObject({
      status: 'found',
      facts: { kind: 'sitting', path: '/parlament/stenograme/sedinte/cdep%3A8980', chamber: 'camera_deputatilor', date: '2026-02-25', transcribed: true, speeches: 3, speakers: 2, partial: false },
    })
    expect(client.getQueryData(parliamentTranscriptQuery('cdep:8980').queryKey)).toBe(transcript)
  })

  it('promises the full text only for a complete transcript', () => {
    const facts = (availability: string) => sittingFacts({ session: { sessionKey: 'cdep:1', availability }, segments: [] } as unknown as ParliamentStenogramTranscript)
    expect(facts('COMPLETE')).toMatchObject({ partial: false })
    expect(facts('PARTIAL')).toMatchObject({ partial: true })
    expect(facts('SOURCE_ONLY')).toMatchObject({ partial: true })
  })

  it('is a 404 when the API does not know it, unlisted when only its source is kept, degraded otherwise', async () => {
    api.fetchParliamentTranscript.mockRejectedValueOnce(failure('not_found'))
    expect(isNotFound(await thrownBy(() => loadSittingPage(new QueryClient(), 'cdep:1')))).toBe(true)
    api.fetchParliamentTranscript.mockRejectedValueOnce(
      new ParliamentStenogramFailureError({ kind: 'transcript_unavailable', reason: 'source_only', message: 'source only', retryable: false }),
    )
    expect(await loadSittingPage(new QueryClient(), 'cdep:2')).toEqual({ status: 'unlisted' })
    // No reason the API names as a fact: an outage, not a page to drop (Codex review, round 2).
    api.fetchParliamentTranscript.mockRejectedValueOnce(failure('transcript_unavailable'))
    expect(await loadSittingPage(new QueryClient(), 'cdep:2b')).toEqual({ status: 'degraded' })
    markResponseDegraded.mockClear()
    api.fetchParliamentTranscript.mockRejectedValueOnce(failure('transport'))
    expect(await loadSittingPage(new QueryClient(), 'cdep:3')).toEqual({ status: 'degraded' })
    expect(markResponseDegraded).toHaveBeenCalledTimes(1)
  })

  it('treats a transcript the API cannot serve right now as an outage, never as a page to drop (Codex review)', async () => {
    api.fetchParliamentTranscript.mockRejectedValueOnce(
      new ParliamentStenogramFailureError({ kind: 'transcript_unavailable', reason: 'projection_unavailable', message: 'down', retryable: true }),
    )
    expect(await loadSittingPage(new QueryClient(), 'cdep:4')).toEqual({ status: 'degraded' })
  })
})

describe('a shared contribution link', () => {
  it('answers with a permanent redirect to its sitting, the contribution highlighted, the language kept', async () => {
    api.fetchParliamentSpeechContext.mockResolvedValue({ speechKey: 'cdep:old', session: { sessionKey: 'cdep:8980' }, segment: { speechKey: 'canon:cdep:8980#00144' }, redirect: null })
    const thrown = await thrownBy(() => loadSpeechPage(new QueryClient(), 'cdep:old', 'en'))
    expect(isRedirect(thrown)).toBe(true)
    expect(thrown).toMatchObject({
      options: { to: '/parlament/stenograme/sedinte/$sessionKey', params: { sessionKey: 'cdep:8980' }, search: { interventie: 'canon:cdep:8980#00144', lang: 'en' }, statusCode: 301 },
    })
  })

  it('names no contribution the server withheld: no public segment, no highlight (Codex review)', async () => {
    api.fetchParliamentSpeechContext.mockResolvedValue({
      speechKey: 'cdep:restricted',
      session: { sessionKey: 'cdep:8980' },
      segment: null,
      redirect: { canonicalSpeechKey: 'canon:cdep:8980#00150' },
    })
    const thrown = (await thrownBy(() => loadSpeechPage(new QueryClient(), 'cdep:restricted', undefined))) as { options: { search: unknown } }
    expect(thrown).toMatchObject({ options: { params: { sessionKey: 'cdep:8980' }, statusCode: 301 } })
    expect(thrown.options.search).toEqual({})
  })

  it('serves the standalone turn unindexed when no sitting holds it, and is a 404 when nothing does', async () => {
    api.fetchParliamentSpeechContext.mockResolvedValue(null)
    api.fetchParliamentSpeechDetail.mockResolvedValueOnce({ speechKey: 'senat:1' })
    expect(await loadSpeechPage(new QueryClient(), 'senat:1', undefined)).toEqual({ status: 'unlisted' })
    api.fetchParliamentSpeechDetail.mockResolvedValueOnce(null)
    expect(isNotFound(await thrownBy(() => loadSpeechPage(new QueryClient(), 'senat:2', undefined)))).toBe(true)
  })
})

it('counts the bills an agenda names, as its page does, not only those with a record here', async () => {
  const { agendaFacts } = await import('./parliament-record-loader')
  // The agenda of 5 May 2026 on the API: one point, one bill, none linked.
  const agenda = { title: 'Ordinea de zi', chamber: 'camera_deputatilor', agendaKey: 'a', itemCount: 1, billCount: 0, namedBillCount: 1 }
  expect(agendaFacts({ agenda } as Parameters<typeof agendaFacts>[0])).toMatchObject({ items: 1, bills: 1 })
})

it('keeps joint assembly identity in agenda and vote facts', async () => {
  const { agendaFacts, voteFacts } = await import('./parliament-record-loader')
  expect(agendaFacts({ agenda: { title: 'Ordinea de zi pentru ședința comună', chamber: 'camera_deputatilor', agendaKey: 'a' } } as Parameters<typeof agendaFacts>[0])).toMatchObject({ chamber: 'comun' })
  expect(voteFacts({ voteId: 'v', chamber: 'comun', tally: { pentru: 1, impotriva: 1 }, outcome: 'egalitate' } as Parameters<typeof voteFacts>[0]))
    .toMatchObject({ chamber: 'comun', path: '/parlament/voturi/camera/v', outcome: 'egalitate' })
})

describe('a vote with a picture of its own', () => {
  it('is the final vote on a bill, in one chamber', async () => {
    const { voteFacts } = await import('./parliament-record-loader')
    const facts = (chamber: string, roles: readonly string[]) =>
      voteFacts({ voteId: 'cdep:1', chamber, title: 'Vot', heldAt: '2026-10-21', outcome: 'adoptat', tally: { pentru: 2, impotriva: 1 }, billLinks: roles.map((role) => ({ billId: '1', role })) } as unknown as ParliamentVoteDetail)
    expect(facts('camera', ['final_adoption', 'final_adoption'])).toMatchObject({ final: true })
    expect(facts('senat', ['final_rejection'])).toMatchObject({ final: true })
    for (const roles of [[], ['amendment'], ['final_adoption', 'amendment']]) expect(facts('camera', roles)).toMatchObject({ final: false })
    expect(facts('comun', ['final_adoption'])).toMatchObject({ final: false })
  })
})

describe('a vote on a bill, in its title', () => {
  const link = (billId: string, billNumber?: string, role = 'final_adoption') => ({ billId, ...(billNumber ? { billNumber } : {}), role })
  const titleOf = async (billLinks: readonly object[], more: object = {}) => {
    const { voteFacts } = await import('./parliament-record-loader')
    return headOf(voteFacts({ voteId: 'cdep:1', chamber: 'camera', title: 'Propunere legislativă', voteSubject: 'Vot final adoptare', heldAt: '2026-12-09', outcome: 'adoptat', tally: { pentru: 229, impotriva: 16 }, billLinks, ...more } as unknown as ParliamentVoteDetail))
  }

  it('carries the bill’s number, so two final votes of one day are told apart', async () => {
    const first = await titleOf([link('1', 'PL-x 555/2025')])
    const second = await titleOf([link('2', 'PL-x 556/2025')])
    expect(first.title).toBe('Vot: PL-x 555/2025 — Vot final adoptare (9 decembrie 2026) — Transparenta.eu')
    expect(second.title).toBe('Vot: PL-x 556/2025 — Vot final adoptare (9 decembrie 2026) — Transparenta.eu')
    expect(first.description).toMatch(/\. PL-x 555\/2025 — Vot final adoptare$/u)
  })

  it('counts two links to one bill as one bill', async () => {
    expect((await titleOf([link('1', 'PL-x 555/2025'), link('1', 'PL-x 555/2025', 'amendment')])).title).toMatch(/^Vot: PL-x 555\/2025 — /u)
    // Its number said by one of the links alone.
    expect((await titleOf([link('1', 'PL-x 555/2025'), link('1')])).title).toMatch(/^Vot: PL-x 555\/2025 — /u)
  })

  it('names no bill where none, or more than one, is linked, or its number is not known', async () => {
    for (const links of [[], [link('1', 'PL-x 555/2025'), link('2', 'PL-x 556/2025')], [link('1')]]) {
      expect((await titleOf(links)).title).toBe('Vot: Vot final adoptare (9 decembrie 2026) — Transparenta.eu')
    }
  })

  it('names the bill where the title cuts a long subject before its number', async () => {
    const { title } = await titleOf([link('1', 'L609/2026')], { voteSubject: `Raport ${'comun al comisiilor sesizate '.repeat(5)}la L609/2026` })
    expect(title).toMatch(/^Vot: L609\/2026 — Raport comun/u)
  })

  it('does not repeat a number the subject already holds', async () => {
    expect((await titleOf([link('1', 'L609/2026')], { chamber: 'senat', title: 'L609/2026 raport de respingere', voteSubject: undefined })).title).toBe('Vot: L609/2026 raport de respingere (9 decembrie 2026) — Transparenta.eu')
  })
})

describe('a bill’s description', () => {
  const SOURCE_TEXTS = [{}, { objectOfRegulation: undefined, summary: 'Devenit Legea nr. 1/2026.' }, { objectOfRegulation: undefined }]
  const describedIn = async (locale: 'ro' | 'en', more: object = {}) => {
    const { billFacts } = await import('./parliament-record-loader')
    return headOf(billFacts({ ...BILL, ...more } as unknown as ParliamentBillDetail), locale)
  }

  it('is, in English, one sentence of its number and chamber, with none of the source’s Romanian text', async () => {
    for (const texts of SOURCE_TEXTS) {
      // The test build translates nothing: the sentence is the message's own.
      expect((await describedIn('en', texts)).description).toBe('Proiectul PL-x 690/2026, înregistrat la Camera Deputaților: etapele, documentele și voturile.')
    }
    expect((await describedIn('en', { number: 'L 334/2026', originatingChamber: 'senat' })).description).toBe('Proiectul L 334/2026, înregistrat la Senat: etapele, documentele și voturile.')
  })

  it('has its English sentences in the catalogue: the test build translates nothing', () => {
    const catalog = readFileSync(resolve(process.cwd(), 'src/locales/en/messages.po'), 'utf8')
    for (const [source, english] of [
      ['Proiectul {number}, înregistrat la Camera Deputaților: etapele, documentele și voturile.', 'Bill {number}, registered at the Chamber of Deputies: its stages, documents and votes.'],
      ['Proiectul {number}, înregistrat la Senat: etapele, documentele și voturile.', 'Bill {number}, registered at the Senate: its stages, documents and votes.'],
    ]) expect(catalog).toContain(`msgid "${source}"\nmsgstr "${english}"\n`)
  })

  it('names no bill by a register number without its year', async () => {
    const { title, description } = await describedIn('en', { number: 'PL-x 690/' })
    expect(title).toMatch(/^Proiect de Lege/u)
    expect(description).not.toContain('690/')
  })

  it('stays the source’s own text in Romanian, and the official title stays in both', async () => {
    expect((await describedIn('ro')).description).toBe('Stabilirea unor măsuri la nivelul administraţiei publice centrale.')
    expect((await describedIn('en')).title).toBe((await describedIn('ro')).title)
    expect((await describedIn('en')).title).toMatch(/^PL-x 690\/2026: Proiect de Lege pentru aprobarea Ordonanţei/u)
  })

  it('is, in English, the official title where the bill has no number: its chamber is not known then', async () => {
    expect((await describedIn('en', { number: '23604', longTitle: 'Proiect de Lege privind arhivele' })).description).toBe('Proiect de Lege privind arhivele.')
  })
})
