import { describe, expect, it } from 'vitest'
import type { LegalActNotice } from '@/schemas/legal'
import { LEGAL_ACT_NEWER_VERSION_NOTICE } from '../mocks/fixtures/legal-act-detail'
import { NOTICE_KINDS, noticePortal, noticeSentence, splitNotices } from './act-notices'
import { formatLegalDate } from './legal-format'

/**
 * The words of the act page's notices (spec `2026-12-08-legislation-act-notices-design.md`, §Design 4): the label is
 * printed as served, the count only when the server gives a positive one, and a version the reader chose gets the
 * sentence that stays true there, with no count.
 */
const formatDate = (value: string) => formatLegalDate(value, 'ro')
const newer = (over: Partial<LegalActNotice> = {}): LegalActNotice => ({ ...LEGAL_ACT_NEWER_VERSION_NOTICE, ...over })
const ofKind = (kind: string): LegalActNotice => ({
  kind,
  portalUrl: 'https://legislatie.just.ro/Public/DetaliiDocumentAfis/234679',
  pageId: null,
  documentId: null,
  newestListedDate: null,
  newestListedLabel: null,
  newerVersions: null,
})
const sentence = (notice: LegalActNotice, chosenVersion = false) => noticeSentence({ notice, chosenVersion, formatDate })

const UNKNOWN = 'Textul de aici poate să nu fie complet sau la zi.'

describe('noticeSentence: a newer version on the Portal, under the default text', () => {
  it('names the newest listed version by its label, with the count', () => {
    expect(sentence(newer())).toBe(
      'Portalul listează și 4 versiuni mai noi, ultima: Consolidarea din 08.08.2026. Nu sunt încă disponibile aici.',
    )
  })

  it('says a single newer version in the singular', () => {
    expect(sentence(newer({ newerVersions: 1 }))).toBe(
      'Portalul listează și o versiune mai nouă: Consolidarea din 08.08.2026. Nu este încă disponibilă aici.',
    )
  })

  it('counts from twenty up with „de"', () => {
    expect(sentence(newer({ newerVersions: 21 }))).toBe(
      'Portalul listează și 21 de versiuni mai noi, ultima: Consolidarea din 08.08.2026. Nu sunt încă disponibile aici.',
    )
  })

  // No count is no claim of how many: never „o versiune", which says exactly one (data owner and Codex, 9 December 2026).
  it('says the label without a count in count-free words', () => {
    expect(sentence(newer({ newerVersions: null }))).toBe(
      'Portalul listează și versiuni mai noi, ultima: Consolidarea din 08.08.2026. Nu sunt încă disponibile aici.',
    )
  })

  it.each([0, -3, 2.5, 9007199254740992])('prints no count for a count of %s', (newerVersions) => {
    const said = sentence(newer({ newerVersions }))
    expect(said).toBe('Portalul listează și versiuni mai noi, ultima: Consolidarea din 08.08.2026. Nu sunt încă disponibile aici.')
    expect(said).not.toMatch(/\d+ (de )?versiuni|o versiune/)
  })

  it('names the newest listed date when there is no label, with the count', () => {
    expect(sentence(newer({ newestListedLabel: null }))).toBe(
      'Portalul listează și 4 versiuni mai noi, ultima din 8 august 2026. Nu sunt încă disponibile aici.',
    )
  })

  it('names the date without a count in count-free words', () => {
    expect(sentence(newer({ newestListedLabel: null, newerVersions: null }))).toBe(
      'Portalul listează și versiuni mai noi, ultima din 8 august 2026. Nu sunt încă disponibile aici.',
    )
  })

  it('says a single newer version by its date in the singular', () => {
    expect(sentence(newer({ newestListedLabel: null, newerVersions: 1 }))).toBe(
      'Portalul listează și o versiune mai nouă, din 8 august 2026. Nu este încă disponibilă aici.',
    )
  })

  it('prints the label as served, never a date read out of it nor the listed date beside it', () => {
    const said = sentence(newer({ newestListedLabel: 'Republicarea din 12.03.2025 (M.Of. nr. 200)', newestListedDate: '2026-08-08' }))
    expect(said).toBe(
      'Portalul listează și 4 versiuni mai noi, ultima: Republicarea din 12.03.2025 (M.Of. nr. 200). Nu sunt încă disponibile aici.',
    )
    expect(said).not.toMatch(/august|2026/)
  })

  it('takes a blank label for none', () => {
    expect(sentence(newer({ newestListedLabel: '   ', newerVersions: null }))).toBe(
      'Portalul listează și versiuni mai noi, ultima din 8 august 2026. Nu sunt încă disponibile aici.',
    )
  })

  it('says the generic sentence when neither a label nor a date names the version', () => {
    expect(sentence(newer({ newestListedLabel: null, newestListedDate: null }))).toBe(UNKNOWN)
    expect(sentence(newer({ newestListedLabel: null, newestListedDate: null }), true)).toBe(UNKNOWN)
  })
})

describe('noticeSentence: a version the reader chose', () => {
  it('says the newest version here is not the Portal\'s latest, naming it by its label', () => {
    expect(sentence(newer(), true)).toBe(
      'Nici cea mai nouă versiune de aici nu este ultima de pe Portal: acolo este listată Consolidarea din 08.08.2026.',
    )
  })

  it('names it by its date when there is no label', () => {
    expect(sentence(newer({ newestListedLabel: null }), true)).toBe(
      'Nici cea mai nouă versiune de aici nu este ultima de pe Portal: acolo este listată o versiune din 8 august 2026.',
    )
  })

  it('never says the count', () => {
    for (const newerVersions of [1, 4, 21, null]) {
      const said = sentence(newer({ newerVersions }), true)
      expect(said).not.toMatch(/versiuni|\d+ de|Nu (este|sunt) încă/)
      expect(said).toMatch(/^Nici cea mai nouă versiune de aici/)
    }
  })
})

describe('noticeSentence: the other kinds', () => {
  it.each([
    [NOTICE_KINDS.textMayDiffer, 'Textul de aici poate diferi de cel de pe Portalul Legislativ.'],
    [NOTICE_KINDS.annexNotServed, 'Unele anexe ale actului nu sunt afișate aici.'],
    ['a_kind_not_known_yet', UNKNOWN],
  ])('says %s in its own words, on any version', (kind, words) => {
    expect(sentence(ofKind(kind))).toBe(words)
    expect(sentence(ofKind(kind), true)).toBe(words)
    // A date, a label or a count sent with them changes nothing.
    expect(sentence({ ...ofKind(kind), newestListedDate: '2026-08-08', newestListedLabel: 'Consolidarea din 08.08.2026', newerVersions: 4 })).toBe(words)
  })

  it('names the three kinds the server sends', () => {
    expect(NOTICE_KINDS).toEqual({
      newerVersionNotServed: 'newer_version_not_served',
      textMayDiffer: 'text_may_differ',
      annexNotServed: 'annex_not_served',
    })
  })
})

describe('splitNotices', () => {
  const first = newer({ newestListedLabel: 'Consolidarea din 01.07.2026' })
  const second = newer()
  const differ = ofKind(NOTICE_KINDS.textMayDiffer)
  const annex = ofKind(NOTICE_KINDS.annexNotServed)

  it('puts the first newer-version notice in the consolidation box when the box is shown, the rest under it in order', () => {
    expect(splitNotices({ notices: [differ, first, annex, second], consolidationBoxShown: true })).toEqual({
      inBox: first,
      warnings: [differ, annex, second],
    })
  })

  it('makes every notice a warning when the box is not shown', () => {
    expect(splitNotices({ notices: [first, differ, second], consolidationBoxShown: false })).toEqual({
      inBox: null,
      warnings: [first, differ, second],
    })
  })

  it('shows two notices of the same kind once each, in the order served', () => {
    const split = splitNotices({ notices: [first, second], consolidationBoxShown: true })
    expect(split.inBox).toBe(first)
    expect(split.warnings).toEqual([second])
    expect(splitNotices({ notices: [first, second], consolidationBoxShown: false }).warnings).toEqual([first, second])
  })

  it('puts nothing in the box without a newer-version notice', () => {
    expect(splitNotices({ notices: [differ, annex], consolidationBoxShown: true })).toEqual({ inBox: null, warnings: [differ, annex] })
    expect(splitNotices({ notices: [], consolidationBoxShown: true })).toEqual({ inBox: null, warnings: [] })
  })
})

describe('noticePortal', () => {
  it('keeps the official Portal\'s address', () => {
    expect(noticePortal(newer())).toBe('https://legislatie.just.ro/Public/DetaliiDocumentAfis/234679')
  })

  it.each([
    ['another site', 'https://example.org/Public/DetaliiDocumentAfis/234679'],
    ['a look-alike host', 'https://legislatie.just.ro.example.org/Public/DetaliiDocumentAfis/234679'],
    ['our own page', '/legislation/acts/66150'],
    ['a script', 'javascript:alert(1)'],
    ['none', null],
  ])('links nothing for %s', (_case, portalUrl) => {
    expect(noticePortal(newer({ portalUrl }))).toBeNull()
  })

  // The Portal's public page only, never an API address, even on its own host (the owner's rule, 5 December 2026).
  it.each([
    'https://legislatie.just.ro/api/Public/DetaliiDocumentAfis/234679',
    'https://legislatie.just.ro/Public/DetaliiDocumentAfis/234679.json',
    'https://legislatie.just.ro/rest/acts/234679',
    'https://legislatie.just.ro/%61pi/acts/234679',
    'https://api.example.org/rest/acts/234679.json',
  ])('links no API address: %s', (portalUrl) => {
    expect(noticePortal(newer({ portalUrl }))).toBeNull()
  })

  // The Portal's public https page only: no credentials, no other port, no plain http (Codex, 9 December 2026).
  it.each([
    ['credentials', 'https://reader@legislatie.just.ro/Public/DetaliiDocumentAfis/234679'],
    ['a user and a password', 'https://reader:secret@legislatie.just.ro/Public/DetaliiDocumentAfis/234679'],
    ['another port', 'https://legislatie.just.ro:8443/Public/DetaliiDocumentAfis/234679'],
    ['plain http', 'http://legislatie.just.ro/Public/DetaliiDocumentAfis/234679'],
  ])('links nothing with %s', (_case, portalUrl) => {
    expect(noticePortal({ portalUrl })).toBeNull()
  })
})
