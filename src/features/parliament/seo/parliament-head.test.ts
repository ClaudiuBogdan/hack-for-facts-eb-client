import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { translatorFor } from '@/lib/i18n'
import { SHARE_IMAGE_VERSIONS } from '@/lib/share-image-version'
import { formatSittingHeadingDay, sittingHeadingMessage } from '../lib/stenogram-sitting-heading'
import { BILL_TAB_VIEWS, buildParliamentRecordHead, FILTERED_VIEW, MEMBER_TAB_VIEWS, type ParliamentRecordFacts } from './parliament-head'

const SITE = 'https://transparenta.eu'

type Head = ReturnType<typeof buildParliamentRecordHead>
const titleOf = (head: Head) => head.meta.find((tag) => 'title' in tag)?.title
const robotsOf = (head: Head) => head.meta.find((tag) => tag.name === 'robots')?.content
const descriptionOf = (head: Head) => head.meta.find((tag) => tag.name === 'description')?.content
const canonicalOf = (head: Head) => head.links.filter((link) => link.rel === 'canonical').map((link) => link.href)

/** The two bills Google folded into one (Search Console, 5 Dec 2026), as the API and cdep.ro give them. */
const BILL_23604: ParliamentRecordFacts = {
  kind: 'bill',
  path: '/parlament/proiecte/23604',
  number: 'PL-x 690/2026',
  title: 'Proiect de Lege pentru aprobarea Ordonanţei de urgenţă a Guvernului nr.40/2026 privind stabilirea unor măsuri la nivelul administraţiei publice centrale',
  summary: 'Proiectul de lege are ca obiect de reglementare stabilirea unor măsuri la nivelul administraţiei publice centrale.',
  status: 'adoptat',
  chamber: 'camera',
}
const BILL_23510: ParliamentRecordFacts = {
  kind: 'bill',
  path: '/parlament/proiecte/23510',
  number: 'PL-x 779/2026',
  title: 'Proiect de Lege pentru modificarea şi completarea Ordonanţei Guvernului nr.1/2000 privind organizarea activităţii şi funcţionarea instituţiilor de medicină legală',
  summary: 'Proiectul de lege are ca obiect de reglementare modificarea şi completarea Ordonanţei Guvernului nr.1/2000.',
  status: 'la comisii',
  chamber: 'camera',
}

describe('parliament record heads (gsc-duplicates-20261207)', () => {
  it('gives two distinct bills two canonicals and two titles, neither the generic shell', () => {
    const first = buildParliamentRecordHead({ facts: BILL_23604, siteUrl: SITE, locale: 'ro' })
    const second = buildParliamentRecordHead({ facts: BILL_23510, siteUrl: SITE, locale: 'ro' })

    expect(canonicalOf(first)).toEqual(['https://transparenta.eu/parlament/proiecte/23604'])
    expect(canonicalOf(second)).toEqual(['https://transparenta.eu/parlament/proiecte/23510'])
    expect(titleOf(first)).not.toBe(titleOf(second))
    expect(descriptionOf(first)).not.toBe(descriptionOf(second))
    for (const head of [first, second]) {
      expect(titleOf(head)).not.toBe('Transparenta.eu')
      expect(robotsOf(head)).toBe('index,follow')
    }
    expect(titleOf(first)).toMatch(/^PL-x 690\/2026: Proiect de Lege pentru aprobarea Ordonanţei de urgenţă/u)
    expect(titleOf(first)).toMatch(/ — Transparenta\.eu$/u)
  })

  it('names its English page and both languages beside it', () => {
    const head = buildParliamentRecordHead({ facts: BILL_23604, siteUrl: SITE, locale: 'en' })
    expect(canonicalOf(head)).toEqual(['https://transparenta.eu/parlament/proiecte/23604?lang=en'])
    expect(head.links).toContainEqual({ rel: 'alternate', hrefLang: 'ro', href: 'https://transparenta.eu/parlament/proiecte/23604' })
    expect(head.links).toContainEqual({ rel: 'alternate', hrefLang: 'x-default', href: 'https://transparenta.eu/parlament/proiecte/23604' })
  })

  it('keeps a record’s tabs crawled but unindexed, with no canonical of their own', () => {
    const tab = buildParliamentRecordHead({ facts: BILL_23604, siteUrl: SITE, locale: 'ro', view: BILL_TAB_VIEWS['/parlament/proiecte/$billId/documente'] })
    expect(robotsOf(tab)).toBe('noindex,follow')
    expect(canonicalOf(tab)).toEqual([])
    expect(titleOf(tab)).toMatch(/^Documente — PL-x 690\/2026: /u)
    expect(Object.keys(MEMBER_TAB_VIEWS)).toHaveLength(8)
    expect(robotsOf(buildParliamentRecordHead({ facts: BILL_23604, siteUrl: SITE, locale: 'ro', view: FILTERED_VIEW }))).toBe('noindex,follow')
  })

  it('gives a bill and a final vote a picture of their own, described without saying what became of them', () => {
    const image = (facts: ParliamentRecordFacts, input: Partial<Parameters<typeof buildParliamentRecordHead>[0]> = {}) => {
      const { meta } = buildParliamentRecordHead({ facts, siteUrl: SITE, locale: 'ro', ...input })
      return ['og:image', 'og:image:alt'].map((property) => meta.find((tag) => tag.property === property)?.content)
    }
    expect(image(BILL_23604)).toEqual([`${SITE}/parlament/proiecte/23604/share-image.png?iv=${SHARE_IMAGE_VERSIONS.bill}`, expect.stringMatching(/^PL-x 690\/2026: Proiect de Lege pentru aprobarea/u)])
    // English for the page's own ?lang=en, never for a language kept in a cookie.
    expect(image(BILL_23604, { locale: 'en' })[0]).not.toContain('lang=en')
    expect(image(BILL_23604, { locale: 'en', imageLang: 'en' })[0]).toBe(`${SITE}/parlament/proiecte/23604/share-image.png?lang=en&iv=${SHARE_IMAGE_VERSIONS.bill}`)

    const vote = { kind: 'vote', path: '/parlament/voturi/camera/cdep%3A37477', chamber: 'camera', title: 'Vot final adoptare', billNumber: null, heldAt: '2026-10-21T12:00:00Z', outcome: 'adoptat', votesFor: 210, votesAgainst: 45, abstentions: 1, final: true } as const
    expect(image(vote)).toEqual([`${SITE}/parlament/voturi/camera/cdep%3A37477/share-image.png?iv=${SHARE_IMAGE_VERSIONS.vote}`, 'Vot: Camera Deputaților, 21 octombrie 2026'])
    expect(image({ ...vote, final: false })).toEqual([undefined, undefined])
  })

  it('names a vote by its subject and day, and says its outcome and tally', () => {
    const head = buildParliamentRecordHead({
      facts: {
        kind: 'vote',
        path: '/parlament/voturi/camera/cdep%3A37477',
        chamber: 'camera',
        title: 'Proiectul de Lege privind aprobarea OUG nr. 40/2026',
        billNumber: null,
        heldAt: '2026-10-21T12:00:00Z',
        outcome: 'adoptat',
        votesFor: 210,
        votesAgainst: 45,
        abstentions: 12,
        final: true,
      },
      siteUrl: SITE,
      locale: 'ro',
    })
    expect(titleOf(head)).toBe('Vot: Proiectul de Lege privind aprobarea OUG nr. 40/2026 (21 octombrie 2026) — Transparenta.eu')
    expect(descriptionOf(head)).toMatch(/^Mai multe voturi .*: 210 pentru, 45 împotrivă, 12 abțineri\. Camera Deputaților, 21 octombrie 2026\./u)
    expect(canonicalOf(head)).toEqual(['https://transparenta.eu/parlament/voturi/camera/cdep%3A37477'])
  })

  it('names a member with their chamber and term', () => {
    const head = buildParliamentRecordHead({
      facts: { kind: 'member', path: '/parlament/membri/2%3A2024%3A302', name: 'Ana Popescu', chamber: 'senat', group: 'PNL', county: 'Cluj', term: '2024–2028' },
      siteUrl: SITE,
      locale: 'ro',
    })
    expect(titleOf(head)).toBe('Ana Popescu, senator, legislatura 2024–2028 — Transparenta.eu')
    expect(descriptionOf(head)).toMatch(/^Ana Popescu: senator, PNL, Cluj, legislatura 2024–2028\./u)
  })

  it('indexes a transcribed sitting, and not one whose words are not transcribed', () => {
    const facts: ParliamentRecordFacts = {
      kind: 'sitting',
      path: '/parlament/stenograme/sedinte/cdep%3A8980',
      chamber: 'camera_deputatilor',
      date: '2026-02-25',
      speeches: 179,
      speakers: 63,
      transcribed: true,
    }
    const head = buildParliamentRecordHead({ facts, siteUrl: SITE, locale: 'ro' })
    expect(titleOf(head)).toBe('Stenograma: Ședința Camerei Deputaților din 25 februarie 2026 — Transparenta.eu')
    expect(descriptionOf(head)).toMatch(/179 intervenții, 63 vorbitori/u)
    expect(robotsOf(head)).toBe('index,follow')
    expect(robotsOf(buildParliamentRecordHead({ facts: { ...facts, transcribed: false }, siteUrl: SITE, locale: 'ro' }))).toBe('noindex,follow')
  })

  it('names a sitting with the h1’s own message, from its date and chamber, never the served title', () => {
    for (const locale of ['ro', 'en'] as const) {
      const facts: ParliamentRecordFacts = { kind: 'sitting', path: '/parlament/stenograme/sedinte/cdep%3A9095', chamber: 'camera_deputatilor', date: '2026-12-07', speeches: 62, speakers: 21, transcribed: true }
      const head = buildParliamentRecordHead({ facts, siteUrl: SITE, locale })
      const name = translatorFor(locale, facts.path)._(sittingHeadingMessage('camera_deputatilor', formatSittingHeadingDay('2026-12-07', locale)))
      expect(titleOf(head)).toBe(`Stenograma: ${name} — Transparenta.eu`)
      expect(descriptionOf(head)?.startsWith(`${name}. `)).toBe(true)
      expect(`${titleOf(head)} ${descriptionOf(head)}`).not.toMatch(/Sittings of the Chamber/u)
    }
    const senate = buildParliamentRecordHead({
      facts: { kind: 'sitting', path: '/parlament/stenograme/sedinte/senat%3Ax', chamber: 'senat', date: '2026-11-11', speeches: 67, speakers: 27, transcribed: true },
      siteUrl: SITE,
      locale: 'ro',
    })
    expect(titleOf(senate)).toBe('Stenograma: Ședința Senatului din 11 noiembrie 2026 — Transparenta.eu')
    const undated = buildParliamentRecordHead({ facts: { kind: 'sitting', path: '/p', chamber: 'comun', date: null, speeches: null, speakers: null, transcribed: true }, siteUrl: SITE, locale: 'ro' })
    expect(titleOf(undated)).toBe('Stenograma: Ședința comună a Camerei Deputaților și Senatului, fără dată în sursă — Transparenta.eu')
  })

  it('cuts a very long title at a word, keeping the site’s name', () => {
    const head = buildParliamentRecordHead({ facts: { ...BILL_23604, title: `${'Proiect de lege foarte lung '.repeat(10)}final` }, siteUrl: SITE, locale: 'ro' })
    expect(titleOf(head)).toMatch(/…— Transparenta\.eu$|… — Transparenta\.eu$/u)
    expect((titleOf(head) ?? '').length).toBeLessThan(150)
  })
})

describe('parliament list heads: page one of each list is indexed, filters and later pages are not (owner, 7 Dec 2026)', () => {
  it('indexes the main page and each list’s page one under its own address (addresses of 9 Dec 2026)', async () => {
    const { buildParliamentListHead } = await import('./parliament-head')
    const hub = buildParliamentListHead({ page: 'hub', siteUrl: SITE, locale: 'ro', search: {} })
    expect(canonicalOf(hub)).toEqual(['https://transparenta.eu/parlament'])
    expect(robotsOf(hub)).toBe('index,follow')
    expect(titleOf(hub)).not.toBe('Transparenta.eu')

    const votes = buildParliamentListHead({ page: 'voturi', siteUrl: SITE, locale: 'en', search: { lang: 'en', page: 1 } })
    expect(canonicalOf(votes)).toEqual(['https://transparenta.eu/parlament/voturi?lang=en'])
    expect(robotsOf(votes)).toBe('index,follow')
    expect(titleOf(votes)).not.toBe(titleOf(hub))

    for (const [page, path] of [
      ['voturi', '/parlament/voturi'],
      ['proiecte', '/parlament/proiecte'],
      ['grupuri', '/parlament/grupuri'],
      ['stenograme', '/parlament/stenograme'],
      ['comisii', '/parlament/comisii'],
      ['agenda', '/parlament/agenda'],
    ] as const) {
      expect(canonicalOf(buildParliamentListHead({ page, siteUrl: SITE, locale: 'ro', search: {} }))).toEqual([`https://transparenta.eu${path}`])
    }
  })

  it('is page one under an address that only carries a tag of whoever shared it', async () => {
    const { buildParliamentListHead, isPageOne } = await import('./parliament-head')
    // Facebook adds `fbclid` to every link that leaves it, a newsletter `utm_*`: neither is a filter of the list.
    for (const search of [{ fbclid: 'abc' }, { utm_source: 'newsletter', utm_medium: 'email' }, { lang: 'ro', gclid: 'x' }]) {
      expect(isPageOne(search, 'agenda')).toBe(true)
      expect(canonicalOf(buildParliamentListHead({ page: 'agenda', siteUrl: SITE, locale: 'ro', search }))).toEqual(['https://transparenta.eu/parlament/agenda'])
    }
    expect(isPageOne({ fbclid: 'abc', q: 'buget' }, 'agenda')).toBe(false)
  })

  it('counts every key the list reads as a filter, and no other list’s', async () => {
    const { isPageOne } = await import('./parliament-head')
    const { ParliamentBillsListSearchSchema, ParliamentMembersListSearchSchema, ParliamentSpeechesSearchSchema, ParliamentVotesListSearchSchema } = await import('@/schemas/parliament-search')
    const { parseAgendaSearch } = await import('../lib/agenda-format')
    const { COMMITTEES_LIST_KEYS } = await import('../lib/committees-list-search')
    const read = {
      proiecte: Object.keys(ParliamentBillsListSearchSchema.schema().shape),
      grupuri: Object.keys(ParliamentMembersListSearchSchema.schema().shape),
      stenograme: Object.keys(ParliamentSpeechesSearchSchema.schema().shape),
      voturi: Object.keys(ParliamentVotesListSearchSchema.schema().shape),
      agenda: Object.keys(parseAgendaSearch({})),
      comisii: [...COMMITTEES_LIST_KEYS],
      // The main page reads no filter: its old `?tab=` answers 301 before a head is built.
      hub: [],
    } as const satisfies Record<Parameters<typeof isPageOne>[1], readonly string[]>
    const every = new Set(Object.values(read).flat())
    for (const [page, own] of Object.entries(read) as [keyof typeof read, readonly string[]][]) {
      for (const key of every) expect(isPageOne({ [key]: 'ceva' }, page), `${page} ${key}`).toBe(!own.includes(key))
    }
  })

  it('keeps a filtered list, a page size and a later page crawled but unindexed', async () => {
    const { buildParliamentListHead } = await import('./parliament-head')
    for (const search of [{ chamber: 'senat' }, { page: 2 }, { from: '2026-01-01' }, { pageSize: 50 }, { page: 1, pageSize: 10 }]) {
      const head = buildParliamentListHead({ page: 'voturi', siteUrl: SITE, locale: 'ro', search })
      expect(robotsOf(head)).toBe('noindex,follow')
      expect(canonicalOf(head)).toEqual([])
    }
  })

})

describe('the groups’ descriptions (owner, 30 Dec 2026)', () => {
  it('promise members and activity, not a figure for unity that the page does not show', async () => {
    const { buildParliamentListHead } = await import('./parliament-head')
    const group = buildParliamentRecordHead({ facts: { kind: 'group', path: '/parlament/grupuri/pnl-senat', name: 'PNL', chamber: 'senat' }, siteUrl: SITE, locale: 'ro' })
    expect(descriptionOf(group)).toBe('PNL, Senatul. Membri și activitate.')
    const groups = buildParliamentListHead({ page: 'grupuri', siteUrl: SITE, locale: 'ro', search: {} })
    expect(descriptionOf(groups)).toBe('Grupurile parlamentare din Camera Deputaților și Senat și membrii lor.')
  })

  it('have the same promise in the English catalogue: the test build translates nothing', () => {
    const catalog = readFileSync(resolve(process.cwd(), 'src/locales/en/messages.po'), 'utf8')
    for (const [source, english] of [
      ['Membri și activitate.', 'Members and activity.'],
      ['Grupurile parlamentare din Camera Deputaților și Senat și membrii lor.', 'The parliamentary groups of the Chamber of Deputies and the Senate and their members.'],
    ]) expect(catalog).toContain(`msgid "${source}"\nmsgstr "${english}"\n`)
  })
})

describe('a group’s roster view (Codex review)', () => {
  it('is filtered by its roster filters only: the language is the same page', async () => {
    const { isGroupViewFiltered } = await import('./parliament-head')
    expect(isGroupViewFiltered({ lang: 'en' } as { readonly q?: unknown })).toBe(false)
    expect(isGroupViewFiltered({})).toBe(false)
    expect(isGroupViewFiltered({ q: 'ion' })).toBe(true)
    expect(isGroupViewFiltered({ judet: 'cluj' })).toBe(true)
    expect(isGroupViewFiltered({ legislatura: '2020' })).toBe(true)
  })
})

describe('a group’s roster view, as the route reads it (Codex review, round 2)', () => {
  it('counts only the filters the roster keeps: a blank search is the whole roster', async () => {
    const { isGroupViewFiltered } = await import('./parliament-head')
    const { parseGroupDetailSearch } = await import('../lib/group-roster')
    expect(isGroupViewFiltered(parseGroupDetailSearch({ q: ' ', lang: 'en' }))).toBe(false)
    expect(isGroupViewFiltered(parseGroupDetailSearch({ q: 'ion' }))).toBe(true)
  })
})

describe('committees of one name in two legislatures (GSC-001 A5)', () => {
  it('never share a title: the legislature is in it', () => {
    const facts = (legislature: string): ParliamentRecordFacts => ({
      kind: 'committee',
      path: `/parlament/comisii/cdep%3A0%3A${legislature}%3A16`,
      name: 'Comisia Parlamentului României pentru Integrare Europeană',
      chamber: 'camera',
      legislature,
    })
    const first = titleOf(buildParliamentRecordHead({ facts: facts('1992'), siteUrl: SITE, locale: 'ro' }))
    const second = titleOf(buildParliamentRecordHead({ facts: facts('1996'), siteUrl: SITE, locale: 'ro' }))
    expect(first).not.toBe(second)
    expect(first).toBe('Comisia Parlamentului României pentru Integrare Europeană — Camera Deputaților, legislatura 1992 — Transparenta.eu')
  })
})

it('labels a joint vote independently of its route and counts one abstention', () => {
  const head = buildParliamentRecordHead({
    facts: { kind: 'vote', chamber: 'comun', title: 'Vot', billNumber: null, path: '/parlament/voturi/camera/test', outcome: 'egalitate', votesFor: 4, votesAgainst: 4, abstentions: 1, heldAt: null, final: false },
    siteUrl: SITE, locale: 'ro',
  })
  expect(descriptionOf(head)).toContain('Egalitate: 4 pentru, 4 împotrivă, 1 abținere. Camerele reunite')
})

it('qualifies partial and filtered readings', () => {
  const facts = { kind: 'sitting', path: '/p', chamber: 'comun', date: null, speeches: 0, speakers: 0, transcribed: true, partial: true } as const
  const head = { facts, siteUrl: SITE, locale: 'ro' } as const
  expect(descriptionOf(buildParliamentRecordHead(head))).toContain('Transcriere parțială')
  expect(descriptionOf(buildParliamentRecordHead({ ...head, view: FILTERED_VIEW }))).toContain('Extras cu intervențiile')
})

it('promises the full text for the Chamber and the joint sittings, not for the Senate', () => {
  const describe = (chamber: string) =>
    descriptionOf(buildParliamentRecordHead({ facts: { kind: 'sitting', path: '/p', chamber, date: '2026-11-11', speeches: 67, speakers: 27, transcribed: true, partial: false }, siteUrl: SITE, locale: 'ro' }))
  expect(describe('camera_deputatilor')).toMatch(/ Textul integral al dezbaterii, pe vorbitori\.$/u)
  expect(describe('comun')).toMatch(/ Textul integral al dezbaterii, pe vorbitori\.$/u)
  expect(describe('senat')).toMatch(/ Textul dezbaterii, pe vorbitori\.$/u)
  // The English half comes from the catalogue itself: a test loads no catalogue at the start.
  const catalog = readFileSync(resolve(process.cwd(), 'src/locales/en/messages.po'), 'utf8')
  expect(catalog).toContain('msgid "Textul dezbaterii, pe vorbitori."\nmsgstr "The text of the debate, by speaker."')
})

it('describes the agenda as a plan', async () => {
  const { buildParliamentListHead } = await import('./parliament-head')
  const description = descriptionOf(buildParliamentListHead({ page: 'agenda', siteUrl: SITE, locale: 'ro', search: {} }))
  expect(description).toContain('propuse')
  expect(description).toContain('ședințele comune')
})
