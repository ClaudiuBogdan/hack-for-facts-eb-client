import { afterEach, describe, expect, it, vi } from 'vitest'

// `msg` is mocked to the interpolated Romanian source, and the stand-in translator marks what it translates for `en`:
// the tests pin which strings go through Lingui, and in which language (as private-company-seo.test.ts does).
const { translatorFor } = vi.hoisted(() => ({
  translatorFor: vi.fn((locale: string) => ({
    _: (message: string) => (locale === 'en' ? `[en] ${message}` : message),
  })),
}))
vi.mock('@/lib/i18n', () => ({ translatorFor }))

/** The date after which repeals and amendments may be missing; a test sets it to null for current data. */
const limit = vi.hoisted(() => ({ value: '2026-05-19' as string | null }))
vi.mock('../lib/act-data-limit', () => ({
  get LEGAL_CHANGES_KNOWN_UNTIL() {
    return limit.value
  },
}))

import { legalActDetailFixture, legalActDetailRichFixture } from '../mocks/fixtures/legal-act-detail'
import type { LegalActDetail } from '@/schemas/legal'
import { SHARE_IMAGE_VERSIONS } from '@/lib/share-image-version'
import { buildLegalActRouteHead as buildHead, describeLegalAct as describe_, isLegalActPageVariant, legalActRouteId, LEGAL_ACT_TEXT_OPEN, publicCitation } from './legal-act-seo'
import { buildLegalActSeoSnapshot } from './legal-act-seo-snapshot'
import type { LegalActAccess } from './legal-act-access'

// The head reads the loader's snapshot of the act and its access signal; the tests build it as the loader does. By
// default an indexed act with no subject (a category-closed act, or an OPEN one without a served subject).
const INDEXED: LegalActAccess = { indexable: true, open: false, subject: null }
const buildLegalActRouteHead = ({ act, access = INDEXED, ...rest }: Omit<Parameters<typeof buildHead>[0], 'seo'> & { readonly act: LegalActDetail; readonly access?: LegalActAccess }) =>
  buildHead({ seo: buildLegalActSeoSnapshot(act, access), ...rest })
const describeLegalAct = ({ act, access = INDEXED, ...rest }: Omit<Parameters<typeof describe_>[0], 'seo'> & { readonly act: LegalActDetail; readonly access?: LegalActAccess }) =>
  describe_({ seo: buildLegalActSeoSnapshot(act, access), ...rest })

/**
 * The act page's head (contract C1–C5, docs/seo-agent-readiness/legislation-plan.md §4.1): the citation names the
 * page; the description says only what the head prints; no AI text and no subject anywhere until the API tells which
 * acts are open (§3).
 */

const SITE = 'https://transparenta.eu'
const ACT = legalActDetailFixture

type Head = ReturnType<typeof buildLegalActRouteHead>
const metaOf = (head: Head, key: string) => head.meta.find((entry) => entry.name === key || entry.property === key)?.content
const titleOf = (head: Head) => head.meta.find((entry) => 'title' in entry)?.title
const linksOf = (head: Head, rel: string) => head.links.filter((link) => link.rel === rel)
const graphOf = (head: Head) => {
  const script = head.scripts[0]?.children
  return script ? (JSON.parse(script) as { '@graph': Array<Record<string, unknown>> })['@graph'] : []
}
const nodeOf = (head: Head, type: string) => graphOf(head).find((node) => node['@type'] === type)

describe('legalActRouteId', () => {
  it('keeps an act id as the API spells it, and spells a zero-padded one without its zeros (a 301)', () => {
    expect(legalActRouteId('6753')).toBe('6753')
    expect(legalActRouteId('9999999999')).toBe('9999999999')
    expect(legalActRouteId('0103524')).toBe('103524')
  })

  it('refuses what is no act id: text, zero, signs, and any run of 11 or more digits (review legislation-seo #2)', () => {
    for (const value of ['abc', '', '0', '000', '-5', '12a', '1.5', '10000000001', String(2n ** 63n - 1n), '9'.repeat(20)]) {
      expect(legalActRouteId(value)).toBeNull()
    }
  })
})

afterEach(() => {
  limit.value = '2026-05-19'
})

describe('the act head', () => {
  it('reads the title, description and structured data from the act page catalogues', () => {
    translatorFor.mockClear()
    buildLegalActRouteHead({ act: ACT, locale: 'en', siteUrl: SITE, search: {} })
    expect(translatorFor.mock.calls).toEqual([['en', `/legislation/acts/${ACT.actId}`], ['en', `/legislation/acts/${ACT.actId}`]])
  })

  const head = buildLegalActRouteHead({ act: ACT, locale: 'ro', siteUrl: SITE, search: {} })

  it('titles the page with the citation, as the h1 says it', () => {
    expect(titleOf(head)).toBe('Legea nr. 2/2020 — Transparenta.eu')
    expect(metaOf(head, 'og:title')).toBe(titleOf(head))
    expect(metaOf(head, 'twitter:title')).toBe(titleOf(head))
  })

  it('describes the act from the facts the head prints, in at most 160 characters', () => {
    const description = metaOf(head, 'description') ?? ''
    // The citation already says „Legea": the type is not repeated.
    expect(description).toBe('Legea nr. 2/2020 — Parlamentul României. Stare: în vigoare (schimbările de după 19 mai 2026 pot lipsi). Intrare în vigoare: 10 ianuarie 2020.')
    expect(description.length).toBeLessThanOrEqual(160)
    expect(metaOf(head, 'og:description')).toBe(description)
  })

  it('carries no AI text and no subject while the API serves no open signal', () => {
    expect(LEGAL_ACT_TEXT_OPEN).toBe(false)
    const everything = JSON.stringify(head)
    expect(everything).not.toContain('aprobă Ordonanța')
    expect(everything).not.toContain('încurajează românii')
  })

  it('is indexed under one canonical, with its language alternates', () => {
    expect(metaOf(head, 'robots')).toBe('index,follow')
    expect(linksOf(head, 'canonical')).toEqual([{ rel: 'canonical', href: `${SITE}/legislation/acts/103524` }])
    expect(linksOf(head, 'alternate').map((link) => [link.hrefLang, link.href])).toEqual([
      ['ro', `${SITE}/legislation/acts/103524`],
      ['en', `${SITE}/legislation/acts/103524?lang=en`],
      ['x-default', `${SITE}/legislation/acts/103524`],
    ])
    expect(metaOf(head, 'og:url')).toBe(`${SITE}/legislation/acts/103524`)
  })

  it('names its share image, in Romanian unless the page URL says English', () => {
    expect(metaOf(head, 'og:image')).toBe(`${SITE}/legislation/acts/103524/share-image.png?iv=${SHARE_IMAGE_VERSIONS['legal-act']}`)
    expect(metaOf(head, 'og:image:alt')).toBe(titleOf(head))
    const english = buildLegalActRouteHead({ act: ACT, locale: 'en', siteUrl: SITE, search: {}, imageLang: 'en' })
    expect(metaOf(english, 'og:image')).toBe(`${SITE}/legislation/acts/103524/share-image.png?lang=en&iv=${SHARE_IMAGE_VERSIONS['legal-act']}`)
    // An English request language with a Romanian URL keeps the Romanian image (owner, 3 Dec 2026).
    const cookieEnglish = buildLegalActRouteHead({ act: ACT, locale: 'en', siteUrl: SITE, search: {} })
    expect(metaOf(cookieEnglish, 'og:image')).not.toContain('lang=en')
  })

  it('states the act as schema.org Legislation, beside the WebPage that is about it', () => {
    const law = nodeOf(head, 'Legislation')
    expect(law).toMatchObject({
      '@id': `${SITE}/legislation/acts/103524#act`,
      name: 'Legea nr. 2/2020',
      legislationType: 'Lege',
      legislationJurisdiction: { '@type': 'Country', name: 'România' },
      // Organization: the issuers include professional bodies (Colegiul Medicilor, UNBR), not only public authorities.
      legislationPassedBy: { '@type': 'Organization', name: 'Parlamentul României' },
      datePublished: '2020-01-07',
      inLanguage: 'ro',
    })
    const page = nodeOf(head, 'WebPage')
    expect(page).toMatchObject({ '@id': `${SITE}/legislation/acts/103524`, about: { '@id': `${SITE}/legislation/acts/103524#act` } })
    expect(JSON.stringify(page)).toContain(`${SITE}/legislation`)
  })
})

describe('the act head, while later repeals and amendments may be missing', () => {
  const headOf = (act: LegalActDetail) => buildLegalActRouteHead({ act, locale: 'ro', siteUrl: SITE, search: {} })

  it('never states the status without its limit, however long the facts are', () => {
    for (const displayCitation of ['Legea nr. 2/2020', 'Ordonanța de urgență nr. 1234/2026', `Hotărârea ${'x'.repeat(70)}`, `Hotărârea ${'x'.repeat(130)}`]) {
      for (const subject of [null, 'privind Codul penal', `privind ${'aprobarea '.repeat(6)}normelor`]) {
        const description = describeLegalAct({ act: { ...ACT, displayCitation }, access: { indexable: true, open: true, subject }, locale: 'ro', textOpen: false })
        expect(description.length).toBeLessThanOrEqual(160)
        if (description.includes('Stare:')) expect(description).toContain('Stare: în vigoare (schimbările de după 19 mai 2026 pot lipsi).')
      }
    }
  })

  it('claims no legal force a missed repeal could have ended; a repeal it holds stays stated', () => {
    for (const status of ['in-vigoare', 'modificat', 'abrogat-partial'] as const) {
      expect(nodeOf(headOf({ ...ACT, status }), 'Legislation')).not.toHaveProperty('legislationLegalForce')
    }
    expect(nodeOf(headOf({ ...ACT, status: 'abrogat' }), 'Legislation')).toMatchObject({ legislationLegalForce: 'https://schema.org/NotInForce' })
  })

  it('states the status plainly again once the date is removed', () => {
    limit.value = null
    const head = headOf(ACT)
    expect(metaOf(head, 'description')).toBe('Legea nr. 2/2020 — Parlamentul României. Stare: în vigoare. Intrare în vigoare: 10 ianuarie 2020. Publicat în Monitorul Oficial nr. 5 din 7 ianuarie 2020.')
    expect(nodeOf(head, 'Legislation')).toMatchObject({ legislationLegalForce: 'https://schema.org/InForce' })
  })
})

describe('the act head, other cases', () => {
  it('makes ?doc=, ?nod= and ?de= views noindex, with no canonical, alternates or JSON-LD (D1)', () => {
    for (const search of [{ doc: '222901' }, { nod: '1.10' }, { de: '2026-05-19' }]) {
      const head = buildLegalActRouteHead({ act: ACT, locale: 'ro', siteUrl: SITE, search })
      expect(metaOf(head, 'robots')).toBe('noindex,follow')
      expect(linksOf(head, 'canonical')).toEqual([])
      expect(linksOf(head, 'alternate')).toEqual([])
      expect(head.scripts).toEqual([])
      expect(metaOf(head, 'og:url')).toBeUndefined()
    }
    expect(isLegalActPageVariant({})).toBe(false)
    expect(isLegalActPageVariant({ doc: undefined, nod: undefined, de: undefined })).toBe(false)
  })

  it('maps a partial repeal to PartiallyInForce, and states no text version the page might date otherwise (review #7)', () => {
    limit.value = null
    const head = buildLegalActRouteHead({ act: legalActDetailRichFixture, locale: 'ro', siteUrl: SITE, search: {} })
    expect(nodeOf(head, 'Legislation')).toMatchObject({ legislationLegalForce: 'https://schema.org/PartiallyInForce' })
    expect(nodeOf(head, 'Legislation')).not.toHaveProperty('legislationDateVersion')
  })

  it('names who passed the act only when the page names one issuer (review #8)', () => {
    for (const issuerSlug of ['act-international', 'ministerul-sanatatiinr-233-din-14-martie-2006casa-nationala-de-asigurari-de-sanatatenr-125-din-15-martie-2006']) {
      const head = buildLegalActRouteHead({ act: { ...ACT, issuerSlug }, locale: 'ro', siteUrl: SITE, search: {} })
      expect(nodeOf(head, 'Legislation')).not.toHaveProperty('legislationPassedBy')
    }
  })

  it('keeps an act with no number to its type and year while acts are not known to be open: its citation carries its words (review #1)', () => {
    const act: LegalActDetail = { ...ACT, displayCitation: 'DECRET privind numirea domnului Ion Popescu', actType: 'decret', actNumber: null, actYear: 2019 }
    const head = buildLegalActRouteHead({ act, locale: 'ro', siteUrl: SITE, search: {} })
    expect(titleOf(head)).toBe('Decret din 2019 — Transparenta.eu')
    expect(JSON.stringify(head)).not.toContain('Popescu')
    expect(publicCitation({ citation: act.displayCitation }, true)).toBe(act.displayCitation)
  })

  it('carries a numbered citation as served, and never one with a run of 11 or more digits', () => {
    expect(publicCitation({ citation: 'Legea nr. 286/2009' }, false)).toBe('Legea nr. 286/2009')
    expect(publicCitation({ citation: 'Doc nr. 251408' }, false)).toBe('Doc nr. 251408')
    expect(publicCitation({ citation: 'Rectificare nr. 5251/2026' }, false)).toBe('Rectificare nr. 5251/2026')
    expect(publicCitation({ citation: 'REGULAMENT privind achizițiile publice' }, false)).toBeNull()
    // The date tail personal-data cleared (4 Dec 2026): „din <day> <Romanian month> <year>", any case, nothing more.
    expect(publicCitation({ citation: 'RAPORT nr. 16192 din 3 noiembrie 2026' }, false)).toBe('RAPORT nr. 16192 din 3 noiembrie 2026')
    expect(publicCitation({ citation: 'RECTIFICARE nr. 5251 din 12 OCTOMBRIE 2026' }, false)).toBe('RECTIFICARE nr. 5251 din 12 OCTOMBRIE 2026')
    expect(publicCitation({ citation: 'Decizia nr. 766 din 15 iunie 2011 (republicată)' }, false)).toBeNull()
    expect(publicCitation({ citation: 'Hotărârea nr. 24 din 28 junie 2006' }, false)).toBeNull()
    expect(publicCitation({ citation: 'Ordinul nr. 5 din 123 mai 2006' }, false)).toBeNull()
    expect(publicCitation({ citation: 'Doc nr. 12345678901' }, true)).toBeNull()
  })

  it('says no status where the API knows none (legal_v2 acts not bridged yet)', () => {
    const act: LegalActDetail = { ...ACT, status: null }
    const head = buildLegalActRouteHead({ act, locale: 'ro', siteUrl: SITE, search: {} })
    expect(nodeOf(head, 'Legislation')).not.toHaveProperty('legislationLegalForce')
    expect(metaOf(head, 'description')).not.toContain('Stare')
  })

  it('writes the English head through the translator', () => {
    const head = buildLegalActRouteHead({ act: ACT, locale: 'en', siteUrl: SITE, search: {} })
    // The citation and the page's own labels are not sentences: only the joining words go through the translator.
    expect(metaOf(head, 'description')).toContain('[en] Stare: în vigoare (schimbările de după May 19, 2026 pot lipsi).')
    expect(metaOf(head, 'description')).toContain('January 10, 2020')
    expect(linksOf(head, 'canonical')[0]?.href).toBe(`${SITE}/legislation/acts/103524?lang=en`)
  })

  it('drops whole parts, never a word, when the facts run past 160 characters', () => {
    const act: LegalActDetail = { ...ACT, displayCitation: 'Ordonanța de urgență nr. 1234/2026', issuerSlug: 'autoritatea-nationala-de-supraveghere-a-prelucrarii-datelor-cu-caracter-personal' }
    const description = describeLegalAct({ act, locale: 'ro', textOpen: false })
    expect(description.length).toBeLessThanOrEqual(160)
    expect(description.endsWith('.')).toBe(true)
    expect(description).toContain('Ordonanța de urgență nr. 1234/2026')
  })

  it('names the type where the citation abbreviates it, and only there', () => {
    const oug: LegalActDetail = { ...ACT, displayCitation: 'OUG nr. 41/2026', actType: 'oug', issuerSlug: null, status: null, entryIntoForce: null }
    expect(describeLegalAct({ act: oug, locale: 'ro', textOpen: false })).toMatch(/^OUG nr\. 41\/2026 — Ordonanță de urgență\./u)
    const hg: LegalActDetail = { ...ACT, displayCitation: 'Hotărârea nr. 24/2006', actType: 'hotarare', issuerSlug: null, status: null, entryIntoForce: null }
    expect(describeLegalAct({ act: hg, locale: 'ro', textOpen: false })).toMatch(/^Hotărârea nr\. 24\/2006\. Publicat/u)
  })

  it('uses the AI description, clamped at a word, once acts are known to be open', () => {
    const description = describeLegalAct({ act: legalActDetailRichFixture, locale: 'ro', textOpen: true })
    expect(description.length).toBeLessThanOrEqual(160)
    expect(legalActDetailRichFixture.summary?.description?.startsWith(description.replace(/…$/u, ''))).toBe(true)
  })

  it('escapes a citation that could close the script', () => {
    const act: LegalActDetail = { ...ACT, displayCitation: 'Legea </script><b>x</b>' }
    const head = buildLegalActRouteHead({ act, locale: 'ro', siteUrl: SITE, search: {} })
    expect(head.scripts[0]?.children).not.toContain('</script>')
  })
})

/** The server's signal in the head (legislation-plan.md §12): the owner's "Only person-marked", the subject for OPEN acts. */
describe('the act head and the access signal', () => {
  it('gives a person-marked act, or one with no readable signal, the full closed head: noindex, no canonical, no JSON-LD, no card', () => {
    for (const access of [{ indexable: false, open: false, subject: null }]) {
      const head = buildLegalActRouteHead({ act: ACT, access, locale: 'ro', siteUrl: SITE, search: {} })
      expect(metaOf(head, 'robots')).toBe('noindex,follow')
      expect(linksOf(head, 'canonical')).toEqual([])
      expect(linksOf(head, 'alternate')).toEqual([])
      expect(head.scripts).toEqual([])
      // No social tags of its own: the site's generic ones and its static image stay.
      expect(metaOf(head, 'og:image')).toBeUndefined()
      expect(metaOf(head, 'og:title')).toBeUndefined()
      expect(titleOf(head)).toBe('Legea nr. 2/2020 — Transparenta.eu')
    }
  })

  it('names an OPEN act with its served subject: in the title, the JSON-LD name and the description', () => {
    const access = { indexable: true, open: true, subject: 'pentru aprobarea Ordonanței de urgență a Guvernului nr. 17/2019 privind programul de stimulare a înnoirii Parcului auto național' }
    const head = buildLegalActRouteHead({ act: ACT, access, locale: 'ro', siteUrl: SITE, search: {} })
    expect(titleOf(head)).toMatch(/^Legea nr\. 2\/2020 pentru aprobarea Ordonanței de urgență .*… — Transparenta\.eu$/u)
    expect((titleOf(head) ?? '').length).toBeLessThanOrEqual(110)
    expect(nodeOf(head, 'Legislation')).toMatchObject({ name: `Legea nr. 2/2020 ${access.subject}` })
    expect(metaOf(head, 'robots')).toBe('index,follow')
    const short = buildLegalActRouteHead({ act: ACT, access: { ...access, subject: 'privind Codul penal' }, locale: 'ro', siteUrl: SITE, search: {} })
    expect(titleOf(short)).toBe('Legea nr. 2/2020 privind Codul penal — Transparenta.eu')
    expect(metaOf(short, 'description')).toMatch(/^Legea nr\. 2\/2020 privind Codul penal — Parlamentul României\./u)
  })

  it('keeps a category-closed act indexed with no subject, as the page is today', () => {
    const head = buildLegalActRouteHead({ act: ACT, access: { indexable: true, open: false, subject: null }, locale: 'ro', siteUrl: SITE, search: {} })
    expect(titleOf(head)).toBe('Legea nr. 2/2020 — Transparenta.eu')
    expect(metaOf(head, 'robots')).toBe('index,follow')
    expect(nodeOf(head, 'Legislation')).toMatchObject({ name: 'Legea nr. 2/2020' })
  })
})

describe('the act head, review round 1', () => {
  it('keeps the whole title near 110 characters, whatever the length of the citation', () => {
    const act: LegalActDetail = { ...ACT, displayCitation: 'Ordonanța de urgență nr. 1234/2026', actType: 'oug' }
    const subject = 'privind stabilirea unor măsuri pentru organizarea și desfășurarea activității în domeniul sănătății publice'
    const head = buildLegalActRouteHead({ act, access: { indexable: true, open: true, subject }, locale: 'ro', siteUrl: SITE, search: {} })
    expect((titleOf(head) ?? '').length).toBeLessThanOrEqual(110)
    expect(titleOf(head)).toMatch(/^Ordonanța de urgență nr\. 1234\/2026 privind .*… — Transparenta\.eu$/u)
  })
})


// Served subjects are long: half have up to 168 characters, nine in ten up to 334, the longest 2,410 (prod, 23 December 2026).
describe('the act head and a long subject', () => {
  const PHRASE = 'privind instituirea unor măsuri în domeniul investițiilor publice, al achizițiilor publice și al fondurilor europene, '
  const subjectOf = (length: number) => PHRASE.repeat(Math.ceil(length / PHRASE.length)).slice(0, length).replace(/ [^ ]*$/u, '')
  const headOf = (subject: string) => buildLegalActRouteHead({ act: ACT, access: { indexable: true, open: true, subject }, locale: 'ro', siteUrl: SITE, search: {} })

  it('describes the act with the first words of a subject that does not fit, cut at a word', () => {
    for (const length of [168, 334, 2410]) {
      const subject = subjectOf(length)
      const description = metaOf(headOf(subject), 'description') ?? ''
      expect(description.length).toBeLessThanOrEqual(160)
      expect(description.length).toBeGreaterThan(130)
      expect(description).toMatch(/^Legea nr\. 2\/2020 privind instituirea unor măsuri .*…$/u)
      // Whole words of the subject and nothing else: no status without its limit, no half word.
      const words = description.slice('Legea nr. 2/2020 '.length, -1)
      expect(subject.startsWith(words)).toBe(true)
      expect(subject.slice(words.length)).toMatch(/^[ ,]/u)
    }
  })

  it('keeps the facts in the page language on the English page: the subject is served in Romanian only', () => {
    const access = { indexable: true, open: true, subject: subjectOf(334) }
    const description = metaOf(buildLegalActRouteHead({ act: ACT, access, locale: 'en', siteUrl: SITE, search: {} }), 'description') ?? ''
    expect(description).toContain('[en] Stare: ')
    expect(description).not.toContain('privind instituirea')
  })

  it('never ends a cut on an abbreviation that lost its number', () => {
    // One long word brings each abbreviation to the last place of the 160 characters; its number no longer fits.
    for (const tail of [' nr.', ' art.', ' alin.', ' lit.', ' pct.', ' poz.', ' Str.', ' (art.', ' art. pct.']) {
      const head = `privind ${'a'.repeat(152 - 'Legea nr. 2/2020 privind '.length - tail.length)}`
      expect(metaOf(headOf(`${head}${tail} 1234567890 din lege`), 'description')).toBe(`Legea nr. 2/2020 ${head}…`)
    }
    const long = `privind ${'a'.repeat(392 - 'Legea nr. 2/2020 privind  art.'.length)}`
    expect(nodeOf(headOf(`${long} art. 1234567890 din lege`), 'Legislation')).toMatchObject({ name: `Legea nr. 2/2020 ${long}…` })
  })

  it('says that an act no longer applies, however long its subject is', () => {
    const access = { indexable: true, open: true, subject: subjectOf(334) }
    for (const [status, word] of [['abrogat', 'abrogat'], ['abrogat-partial', 'abrogat parțial'], ['iesit-din-vigoare', 'ieșit din vigoare'], ['suspendat', 'suspendat']] as const) {
      const text = `Stare: ${word} (schimbările de după 19 mai 2026 pot lipsi).`
      const description = metaOf(buildLegalActRouteHead({ act: { ...ACT, status }, access, locale: 'ro', siteUrl: SITE, search: {} }), 'description') ?? ''
      expect(description).toMatch(/^Legea nr\. 2\/2020 privind instituirea unor măsuri .*… Stare: /u)
      expect(description.endsWith(text)).toBe(true)
      expect(description.length).toBeLessThanOrEqual(160)
      // A subject that fits, but leaves no room for the status beside it, is cut for it too.
      const medium = metaOf(buildLegalActRouteHead({ act: { ...ACT, status }, access: { ...access, subject: subjectOf(130) }, locale: 'ro', siteUrl: SITE, search: {} }), 'description') ?? ''
      expect(medium.endsWith(text)).toBe(true)
    }
  })

  it('says of a rejected ordinance which law rejected it, beside a cut subject too, with no limit in time', () => {
    const act: LegalActDetail = { ...ACT, status: 'iesit-din-vigoare', rejectedBy: { actId: '144315', name: 'Legea nr. 117/2001' } }
    const description = (subject: string) => metaOf(buildLegalActRouteHead({ act, access: { indexable: true, open: true, subject }, locale: 'ro', siteUrl: SITE, search: {} }), 'description') ?? ''
    expect(description('privind apele')).toContain('Stare: respinsă prin Legea nr. 117/2001.')
    expect(description(subjectOf(334))).toMatch(/… Stare: respinsă prin Legea nr\. 117\/2001\.$/u)
    expect(description(subjectOf(334)).length).toBeLessThanOrEqual(160)
  })

  it('closes a subject that stands whole with a full stop, and one that is cut with the ellipsis alone', () => {
    const whole = `privind ${'măsuri '.repeat(17)}publice`
    const act: LegalActDetail = { ...ACT, displayCitation: 'HG nr. 171/2000', actType: 'hotarare' }
    const description = metaOf(buildLegalActRouteHead({ act, access: { indexable: true, open: true, subject: whole }, locale: 'ro', siteUrl: SITE, search: {} }), 'description')
    expect(description).toBe(`HG nr. 171/2000 ${whole}.`)
    const company = whole.replace(/publice$/u, 'cu S.A.')
    expect(metaOf(buildLegalActRouteHead({ act, access: { indexable: true, open: true, subject: company }, locale: 'ro', siteUrl: SITE, search: {} }), 'description')).toBe(`HG nr. 171/2000 ${company}`)
  })

  it('keeps the facts beside a subject that fits', () => {
    expect(metaOf(headOf('privind Codul penal'), 'description')).toContain('Stare: ')
  })

  it('names the act in the structured data whole for nine subjects in ten, and never without a bound', () => {
    const usual = subjectOf(334)
    expect(nodeOf(headOf(usual), 'Legislation')).toMatchObject({ name: `Legea nr. 2/2020 ${usual}` })
    const name = String(nodeOf(headOf(subjectOf(2410)), 'Legislation')?.name)
    expect(name.length).toBeLessThanOrEqual(400)
    expect(name).toMatch(/^Legea nr\. 2\/2020 privind .*…$/u)
  })
})

// People look for „Codul fiscal", not for „Legea nr. 227/2015"; the hub's curated list names the codes (legal-hub-codes.ts).
describe('the act head of a code or law the hub names', () => {
  const headOf = (act: LegalActDetail, access: LegalActAccess, locale: 'ro' | 'en' = 'ro') => buildLegalActRouteHead({ act, access, locale, siteUrl: SITE, search: {} })
  const FISCAL: LegalActDetail = { ...ACT, actId: '66150', displayCitation: 'Legea nr. 227/2015' }
  const CATEGORY_CLOSED: LegalActAccess = { indexable: true, open: false, subject: null }

  it('leads with the everyday name in the title, the description, the JSON-LD and the breadcrumb, the citation beside it', () => {
    const head = headOf(FISCAL, CATEGORY_CLOSED)
    expect(titleOf(head)).toBe('Codul fiscal (Legea nr. 227/2015) — Transparenta.eu')
    expect(metaOf(head, 'og:title')).toBe('Codul fiscal (Legea nr. 227/2015) — Transparenta.eu')
    expect(metaOf(head, 'description')).toMatch(/^Codul fiscal \(Legea nr\. 227\/2015\)/u)
    // The Legislation node is one thing on both pages: its cited name, the everyday one beside it.
    expect(nodeOf(head, 'Legislation')).toMatchObject({ name: 'Legea nr. 227/2015', alternateName: 'Codul fiscal' })
    expect(metaOf(head, 'description')).toMatch(/^Codul fiscal \(Legea nr\. 227\/2015\) — Parlamentul României\. Stare: /u)
    expect(JSON.stringify(nodeOf(head, 'WebPage')?.breadcrumb)).toContain('Codul fiscal (Legea nr. 227/2015)')
  })

  it('does not repeat the subject beside the name', () => {
    const head = headOf({ ...ACT, actId: '6753', displayCitation: 'Legea nr. 286/2009' }, { indexable: true, open: true, subject: 'privind Codul penal' })
    expect(titleOf(head)).toBe('Codul penal (Legea nr. 286/2009) — Transparenta.eu')
    expect(metaOf(head, 'description')).not.toContain('privind Codul penal')
    expect(nodeOf(head, 'Legislation')).toMatchObject({ name: 'Legea nr. 286/2009 privind Codul penal', alternateName: 'Codul penal' })
  })

  it('names the Constitution alone: the layer cites it as a document number', () => {
    const head = headOf({ ...ACT, actId: '185829', displayCitation: 'Doc nr. 47355', actType: 'constitutie' }, CATEGORY_CLOSED)
    expect(titleOf(head)).toBe('Constituția României — Transparenta.eu')
    expect(nodeOf(head, 'Legislation')).toMatchObject({ name: 'Constituția României' })
  })

  it('gives the name to no act served under another citation than the one beside it in the list', () => {
    // The ids are the layer's and have moved before (generation 6): the Civil Code must never carry the name of another act.
    const moved = headOf({ ...FISCAL, displayCitation: 'Legea nr. 21/2020' }, { indexable: true, open: true, subject: 'privind Codul aerian' })
    expect(titleOf(moved)).toBe('Legea nr. 21/2020 privind Codul aerian — Transparenta.eu')
  })

  it('says the name in the page language', () => {
    const head = headOf(FISCAL, CATEGORY_CLOSED, 'en')
    expect(titleOf(head)).toBe('[en] Codul fiscal (Legea nr. 227/2015) — Transparenta.eu')
    expect(nodeOf(head, 'Legislation')).toMatchObject({ name: 'Legea nr. 227/2015', alternateName: '[en] Codul fiscal' })
  })

  it('names nothing on a closed act, whatever its id', () => {
    expect(titleOf(headOf(FISCAL, { indexable: false, open: false, subject: null }))).toBe('Legea nr. 227/2015 — Transparenta.eu')
  })
})
