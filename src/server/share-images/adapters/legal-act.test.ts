import { afterEach, describe, expect, it, vi } from 'vitest'
import { legalActDetailFixture, legalActDetailRichFixture } from '@/features/legal/mocks/fixtures/legal-act-detail'
import type { LegalActDetail } from '@/schemas/legal'

const { fetchLegalActDetail, readLegalActAccess, dynamicActivate } = vi.hoisted(() => ({ fetchLegalActDetail: vi.fn(), readLegalActAccess: vi.fn(), dynamicActivate: vi.fn(async () => undefined) }))
vi.mock('@/features/legal/api/legal-act-api', () => ({ fetchLegalActDetail }))
vi.mock('@/features/legal/api/legal-act-access-api', () => ({ readLegalActAccess }))
vi.mock('@/lib/i18n', () => ({ dynamicActivate }))
/** The date after which repeals and amendments may be missing; null when the data is current. */
const limit = vi.hoisted(() => ({ value: null as string | null }))
vi.mock('@/features/legal/lib/act-data-limit', () => ({
  get LEGAL_CHANGES_KNOWN_UNTIL() {
    return limit.value
  },
}))

import { legalActShareModel, loadLegalActShare } from './legal-act'
import { renderLegalActShare } from '../templates/legal-act'
import { checkedTree } from '../render'

/**
 * The act's share image shows what the page's head shows (legislation-plan.md §4.2): status, type and issuer, the
 * citation, the head's facts. The act's own texts (AI summary, subject) only once the act is known to be open (§3).
 */

const ACT = legalActDetailFixture

afterEach(() => {
  limit.value = null
})

describe('legalActShareModel', () => {
  it('draws the head\'s identity and facts, in Romanian', () => {
    expect(legalActShareModel({ act: ACT, locale: 'ro', textOpen: false, subject: null })).toEqual({
      section: 'Legislație',
      period: '2020',
      source: 'Portalul legislativ',
      kind: 'Lege · Parlamentul României',
      status: { word: 'În vigoare', shape: 'full', tone: 'live' },
      citation: 'Legea nr. 2/2020',
      subject: null,
      summary: null,
      cited: null,
      facts: [
        { label: 'Publicat în Monitorul Oficial nr. 5', value: '7 ianuarie 2020', wrap: true },
        { label: 'Intrare în vigoare', value: '10 ianuarie 2020' },
      ],
    })
  })

  it('draws the subject it is given (the served subject of an OPEN act), and the AI summary only with the text switch', () => {
    const model = legalActShareModel({ act: legalActDetailRichFixture, locale: 'ro', textOpen: false, subject: 'privind achizițiile publice' })
    expect(model.subject).toBe('privind achizițiile publice')
    expect(model.summary).toBeNull()
    expect(legalActShareModel({ act: legalActDetailRichFixture, locale: 'ro', textOpen: false, subject: null }).subject).toBeNull()
  })

  it('carries the AI description with the page\'s own disclosure, and the subject, once open', () => {
    const model = legalActShareModel({ act: legalActDetailRichFixture, locale: 'ro', textOpen: true, subject: 'privind achizițiile publice' })
    expect(model.subject).toBe('privind achizițiile publice')
    expect(model.summary).toEqual({ text: legalActDetailRichFixture.summary?.description, label: 'Rezumat generat de AI din textul actului, nu textul legii' })
  })

  it('counts the citations the page states, in the language\'s digits, only when there are some', () => {
    expect(legalActShareModel({ act: legalActDetailRichFixture, locale: 'ro', textOpen: false, subject: null }).cited).toEqual({ label: 'citări primite', value: '2.621' })
    expect(legalActShareModel({ act: legalActDetailRichFixture, locale: 'en', textOpen: false, subject: null }).cited).toEqual({ label: 'citations received', value: '2,621' })
    expect(legalActShareModel({ act: { ...ACT, inDegree: null }, locale: 'ro', textOpen: false, subject: null }).cited).toBeNull()
  })

  it('draws no count the page distrusts: the incoming total it validated, not the raw column (review #9)', () => {
    const rich = legalActDetailRichFixture
    const distrusted: LegalActDetail = { ...rich, inDegree: 1, inLinks: rich.inLinks === null ? null : { ...rich.inLinks, totalCount: null } }
    expect(legalActShareModel({ act: distrusted, locale: 'ro', textOpen: false, subject: null }).cited).toBeNull()
  })

  it('draws an act with no number by its type and year while acts are not known to be open (review #1)', () => {
    const act: LegalActDetail = { ...ACT, displayCitation: 'DECRET privind numirea domnului Ion Popescu', actType: 'decret', actNumber: null, actYear: 2019 }
    expect(legalActShareModel({ act, locale: 'ro', textOpen: false, subject: null }).citation).toBe('Decret din 2019')
    expect(legalActShareModel({ act, locale: 'en', textOpen: false, subject: null }).citation).toBe('Decret of 2019')
  })

  it('says no status where the API knows none, and marks a partial repeal as the page does', () => {
    expect(legalActShareModel({ act: { ...ACT, status: null }, locale: 'ro', textOpen: false, subject: null }).status).toBeNull()
    expect(legalActShareModel({ act: { ...ACT, status: 'necunoscut' }, locale: 'ro', textOpen: false, subject: null }).status).toBeNull()
    expect(legalActShareModel({ act: legalActDetailRichFixture, locale: 'ro', textOpen: false, subject: null }).status).toEqual({ word: 'Abrogat parțial', shape: 'half', tone: 'partial' })
  })

  it('draws only a status no later repeal could change while later repeals may be missing', () => {
    limit.value = '2026-05-19'
    const statusOf = (status: LegalActDetail['status']) => legalActShareModel({ act: { ...ACT, status }, locale: 'ro', textOpen: false, subject: null }).status
    for (const status of ['in-vigoare', 'modificat', 'abrogat-partial', 'suspendat'] as const) expect(statusOf(status)).toBeNull()
    expect(statusOf('abrogat')).toEqual({ word: 'Abrogat', shape: 'ring', tone: 'blocked' })
    expect(statusOf('iesit-din-vigoare')).toMatchObject({ shape: 'ring', tone: 'quiet' })
  })

  it('writes its own labels in English for an English image; the law\'s words stay as written', () => {
    const model = legalActShareModel({ act: ACT, locale: 'en', textOpen: true, subject: null })
    expect(model).toMatchObject({ section: 'Legislation', source: 'Legislative Portal', citation: 'Legea nr. 2/2020' })
    expect(model.facts[1]).toEqual({ label: 'Entry into force', value: 'January 10, 2020' })
    expect(model.summary?.label).toBe('AI-generated summary of the act (in Romanian), not the law')
  })

  it('draws a card the engine accepts, under the 11-digit guard', () => {
    const element = renderLegalActShare({ data: legalActShareModel({ act: legalActDetailRichFixture, locale: 'ro', textOpen: true, subject: 'privind achizițiile publice' }), locale: 'ro', assets: { logo: 'data:image/png;base64,' } })
    expect(() => checkedTree(element)).not.toThrow()
  })
})

describe('loadLegalActShare', () => {
  const signal = new AbortController().signal

  it('reads the act as the page does, in the image\'s language, with an OPEN act\'s served subject', async () => {
    fetchLegalActDetail.mockResolvedValueOnce(ACT)
    readLegalActAccess.mockResolvedValueOnce({ indexing: 'OPEN', indexingReason: 'OPEN', subject: 'privind Codul penal' })
    const model = await loadLegalActShare({ params: { actId: '103524' }, locale: 'en', signal })
    expect(fetchLegalActDetail).toHaveBeenCalledWith('103524', signal)
    expect(readLegalActAccess).toHaveBeenCalledWith('103524', signal)
    expect(dynamicActivate).toHaveBeenCalledWith('en', { pathname: '/legislation/acts/103524' })
    expect(model?.citation).toBe('Legea nr. 2/2020')
    expect(model?.subject).toBe('privind Codul penal')
    expect(model?.summary).toBeNull()
  })

  it('draws a category-closed act with no subject, and none for a person-marked act or one without a signal (the section card)', async () => {
    fetchLegalActDetail.mockResolvedValueOnce(ACT)
    readLegalActAccess.mockResolvedValueOnce({ indexing: 'CLOSED', indexingReason: 'INDIVIDUAL', subject: 'privind ceva' })
    await expect(loadLegalActShare({ params: { actId: '103524' }, locale: 'ro', signal })).resolves.toMatchObject({ subject: null })
    fetchLegalActDetail.mockResolvedValueOnce(ACT)
    readLegalActAccess.mockResolvedValueOnce({ indexing: 'CLOSED', indexingReason: 'PERSON_MARKER', subject: null })
    await expect(loadLegalActShare({ params: { actId: '103524' }, locale: 'ro', signal })).resolves.toBeNull()
    fetchLegalActDetail.mockResolvedValueOnce(ACT)
    readLegalActAccess.mockResolvedValueOnce(null)
    await expect(loadLegalActShare({ params: { actId: '103524' }, locale: 'ro', signal })).resolves.toBeNull()
  })

  it('fails when the act or its signal cannot be read: no answer about the act, and never its own card', async () => {
    fetchLegalActDetail.mockResolvedValueOnce(ACT)
    readLegalActAccess.mockRejectedValueOnce(new Error('GraphQL errors: indexing could not be read'))
    await expect(loadLegalActShare({ params: { actId: '103524' }, locale: 'ro', signal })).rejects.toThrow('could not be read')
    fetchLegalActDetail.mockRejectedValueOnce(new Error('API down'))
    readLegalActAccess.mockResolvedValueOnce({ indexing: 'OPEN', indexingReason: 'OPEN', subject: null })
    await expect(loadLegalActShare({ params: { actId: '103524' }, locale: 'ro', signal })).rejects.toThrow('API down')
  })

  it('draws nothing for an act the API does not have (the section card)', async () => {
    fetchLegalActDetail.mockResolvedValueOnce(null)
    readLegalActAccess.mockResolvedValueOnce(null)
    await expect(loadLegalActShare({ params: { actId: '999999999' }, locale: 'ro', signal })).resolves.toBeNull()
  })

  it('names an act served without a citation by its type and year', async () => {
    const empty: LegalActDetail = { ...ACT, displayCitation: '' }
    fetchLegalActDetail.mockResolvedValueOnce(empty)
    readLegalActAccess.mockResolvedValueOnce({ indexing: 'CLOSED', indexingReason: 'INDIVIDUAL', subject: null })
    await expect(loadLegalActShare({ params: { actId: '103524' }, locale: 'ro', signal })).resolves.toMatchObject({ citation: 'Lege din 2020' })
  })
})
