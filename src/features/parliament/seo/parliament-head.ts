import type { I18n, MessageDescriptor } from '@lingui/core'
import { msg, plural } from '@lingui/core/macro'
import { getSiteUrl } from '@/config/env'
import { createPublicPageCacheHeaders } from '@/lib/http-cache'
import { translatorFor } from '@/lib/i18n'
import { buildRouteHead, type BreadcrumbLevel, type RouteHeadImage, type SeoLocale } from '@/lib/page-head'
import { SHARE_IMAGE_VERSIONS } from '@/lib/share-image-version'
import { createDegradedHeaders } from '@/lib/ssr/page-response'
import { PARLIAMENT_BILLS_LIST_KEYS, PARLIAMENT_MEMBERS_LIST_KEYS, PARLIAMENT_VOTES_LIST_KEYS } from '@/schemas/parliament-search'
import { COMMITTEES_LIST_KEYS } from '../lib/committees-list-search'
import { parliamentListSection, type ParliamentListSectionId } from '../lib/parliament-sections'
import { formatSittingHeadingDay, promisesFullText, sittingHeadingMessage } from '../lib/stenogram-sitting-heading'

/**
 * The heads of the parliament pages (gsc-duplicates-20261207). Every bill, vote, member, sitting, committee, group and
 * agenda day was served the same generic shell — "Transparenta.eu", no canonical — so Google folded distinct records
 * into one (`/parlament/proiecte/23604` under `/23510`). Each record page now names itself: its own title and
 * description, a self-canonical built from the record's own key, and the ro/en alternates.
 *
 * Owner, 7 Dec 2026: a record's base page is indexed; its tabs and filtered views are `noindex,follow` (crawled, links
 * followed). A view of the same content (`?interventie=` in a sitting) keeps the base page's canonical.
 *
 * This module is in the route files' eager chunk: it takes plain facts, never the parliament schemas
 * (`-route-tree-weight.test.ts`); the facts are read by `parliament-record-loader.ts`, loaded with the loaders.
 */

export type ParliamentChamberKey = 'camera' | 'senat' | 'comun'

export type ParliamentRecordFacts =
  | {
      readonly kind: 'bill'
      readonly path: string
      readonly number: string | null
      readonly title: string
      readonly summary: string | null
      readonly status: string | null
      /** The chamber whose register the number is from. */
      readonly chamber: 'camera' | 'senat' | null
    }
  | {
      readonly kind: 'vote'
      readonly path: string
      readonly chamber: ParliamentChamberKey
      readonly title: string
      /** The number of the bill voted on, where exactly one is linked. */
      readonly billNumber: string | null
      readonly heldAt: string | null
      readonly outcome: 'adoptat' | 'respins' | 'egalitate' | 'necunoscut'
      readonly votesFor: number
      readonly votesAgainst: number
      readonly abstentions: number | null
      /** The final vote on a bill, in one chamber: only such a vote has a picture of its own. */
      readonly final: boolean
    }
  | {
      readonly kind: 'member'
      readonly path: string
      readonly name: string
      readonly chamber: ParliamentChamberKey
      readonly group: string | null
      readonly county: string | null
      readonly term: string | null
    }
  | {
      readonly kind: 'sitting'
      readonly path: string
      /** The served chamber token (`camera_deputatilor`, `senat`, `comun`): with the date, the sitting's name. */
      readonly chamber: string | null
      readonly date: string | null
      readonly speeches: number | null
      readonly speakers: number | null
      /** False when the sitting is known but its words are not (a capture kept as source only): no page to index. */
      readonly transcribed: boolean
      readonly partial?: boolean
    }
  | {
      readonly kind: 'committee'
      readonly path: string
      readonly name: string
      readonly chamber: ParliamentChamberKey | null
      readonly legislature: string | null
    }
  | {
      readonly kind: 'group'
      readonly path: string
      readonly name: string
      readonly chamber: ParliamentChamberKey | null
    }
  | {
      readonly kind: 'agenda'
      readonly path: string
      readonly title: string
      readonly chamber: ParliamentChamberKey | null
      readonly date: string | null
      readonly items: number | null
      readonly bills: number | null
    }

const SITE_SUFFIX = ' — Transparenta.eu'
/** Where a record's own title is cut inside the page title, so the site's name and a tab's stay in view. */
const TITLE_PART_MAX = 110

const CHAMBER: Record<ParliamentChamberKey, MessageDescriptor> = {
  camera: msg`Camera Deputaților`,
  senat: msg`Senatul`,
  comun: msg`Camerele reunite`,
}

const VOTE_RESULT = {
  adoptat: msg`Mai multe voturi „pentru” decât „împotrivă”`,
  respins: msg`Mai multe voturi „împotrivă” decât „pentru”`,
  egalitate: msg`Egalitate`,
  necunoscut: msg`Rezultat nepublicat`,
}

function clampTitle(text: string): string {
  const clean = text.replace(/\s+/gu, ' ').trim()
  if (clean.length <= TITLE_PART_MAX) return clean
  return `${clean.slice(0, TITLE_PART_MAX - 1).replace(/ [^ ]*$/u, '').replace(/[ ,;:.–—-]+$/u, '')}…`
}

function formatDate(value: string | null, locale: SeoLocale): string | null {
  if (!value) return null
  const day = /^(\d{4})-(\d{2})-(\d{2})/u.exec(value)
  if (!day) return null
  const date = new Date(Date.UTC(Number(day[1]), Number(day[2]) - 1, Number(day[3])))
  if (Number.isNaN(date.getTime())) return null
  return new Intl.DateTimeFormat(locale === 'en' ? 'en-GB' : 'ro-RO', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(date)
}

function formatCount(value: number, locale: SeoLocale): string {
  return new Intl.NumberFormat(locale === 'en' ? 'en-GB' : 'ro-RO').format(value)
}

const join = (parts: readonly (string | null | undefined)[], separator = ', ') => parts.filter((part): part is string => Boolean(part)).join(separator)

/** A bill in one sentence of our own words; null where its number or register is not known. */
function billSentence({ number, chamber }: Extract<ParliamentRecordFacts, { readonly kind: 'bill' }>, translator: I18n): string | null {
  if (!number || !chamber) return null
  return translator._(
    chamber === 'senat'
      ? msg`Proiectul ${number}, înregistrat la Senat: etapele, documentele și voturile.`
      : msg`Proiectul ${number}, înregistrat la Camera Deputaților: etapele, documentele și voturile.`,
  )
}

/** The record's own name and sentence, in the response's language around the source's words. */
function describeRecord(facts: ParliamentRecordFacts, translator: I18n, locale: SeoLocale, filtered: boolean): { readonly title: string; readonly description: string } {
  switch (facts.kind) {
    case 'bill': {
      const title = facts.number ? `${facts.number}: ${clampTitle(facts.title)}` : clampTitle(facts.title)
      const named = facts.number ? `${facts.number}: ${facts.title}.` : `${facts.title}.`
      // The source's summary and stage are in Romanian: the English page says the bill in words of its own.
      if (locale === 'en') return { title, description: billSentence(facts, translator) ?? named }
      const status = facts.status ? translator._(msg`Stadiu: ${facts.status}.`) : null
      return { title, description: facts.summary ? facts.summary : join([named, status], ' ') }
    }
    case 'vote': {
      const chamber = translator._(CHAMBER[facts.chamber])
      const date = formatDate(facts.heldAt, locale)
      const votesFor = formatCount(facts.votesFor, locale)
      const votesAgainst = formatCount(facts.votesAgainst, locale)
      const abstentions = facts.abstentions
      // „Vot final adoptare" is the subject of many votes in one day: the bill tells them apart. Some subjects hold its number.
      const numbered = (shown: string) => (facts.billNumber && !shown.includes(facts.billNumber) ? facts.billNumber : null)
      const tally = facts.outcome === 'necunoscut' ? null : join([
        translator._(msg`${votesFor} pentru, ${votesAgainst} împotrivă`),
        abstentions === null ? null : translator._(msg`${plural(abstentions, { one: '# abținere', few: '# abțineri', other: '# de abțineri' })}`),
      ])
      return {
        title: `${translator._(msg`Vot`)}: ${join([numbered(clampTitle(facts.title)), clampTitle(facts.title)], ' — ')}${date ? ` (${date})` : ''}`,
        description: `${join([translator._(VOTE_RESULT[facts.outcome]), tally], ': ')}. ${join([chamber, date])}. ${join([numbered(facts.title), facts.title], ' — ')}`,
      }
    }
    case 'member': {
      const role = facts.chamber === 'senat' ? translator._(msg`senator`) : translator._(msg`deputat`)
      const term = facts.term ? translator._(msg`legislatura ${facts.term}`) : null
      return {
        title: `${facts.name}, ${join([role, term])}`,
        description: `${facts.name}: ${join([role, facts.group, facts.county, term])}. ${translator._(msg`Voturi, intervenții, inițiative legislative și întrebări în Parlamentul României.`)}`,
      }
    }
    case 'sitting': {
      // The page's h1, the same message: the served title is English on the Chamber's Romanian page and letter-spaced
      // on the Senate's, so it stays out of the head.
      const name = translator._(sittingHeadingMessage(facts.chamber, formatSittingHeadingDay(facts.date, locale)))
      const debate = promisesFullText(facts.chamber) ? msg`Textul integral al dezbaterii, pe vorbitori.` : msg`Textul dezbaterii, pe vorbitori.`
      const reading = filtered ? msg`Extras cu intervențiile vorbitorilor selectați.` : facts.partial ? msg`Transcriere parțială.` : debate
      const counts =
        !filtered && !facts.partial && facts.speeches !== null && facts.speakers !== null
          ? translator._(msg`${formatCount(facts.speeches, locale)} intervenții, ${formatCount(facts.speakers, locale)} vorbitori`)
          : null
      return {
        title: `${translator._(msg`Stenograma`)}: ${clampTitle(name)}`,
        description: `${name}. ${counts ? `${counts}. ` : ''}${translator._(reading)}`,
      }
    }
    case 'committee': {
      const chamber = facts.chamber ? translator._(CHAMBER[facts.chamber]) : null
      const legislature = facts.legislature ? translator._(msg`legislatura ${facts.legislature}`) : null
      return {
        // A committee's name repeats across legislatures: the legislature tells two apart (GSC-001 A5).
        title: join([clampTitle(facts.name), join([chamber, legislature])], ' — '),
        description: `${join([facts.name, chamber, legislature])}. ${translator._(msg`Membri, documente și proiecte în lucru.`)}`,
      }
    }
    case 'group': {
      const chamber = facts.chamber ? translator._(CHAMBER[facts.chamber]) : null
      return {
        title: join([clampTitle(facts.name), chamber], ' — '),
        description: `${join([facts.name, chamber])}. ${translator._(msg`Membri și activitate.`)}`,
      }
    }
    case 'agenda': {
      const chamber = facts.chamber ? translator._(CHAMBER[facts.chamber]) : null
      const date = formatDate(facts.date, locale)
      const items = facts.items !== null ? translator._(msg`${formatCount(facts.items, locale)} puncte`) : null
      const bills = facts.bills !== null ? translator._(msg`${formatCount(facts.bills, locale)} proiecte de lege`) : null
      return {
        title: join([clampTitle(facts.title), chamber], ' — '),
        description: `${join([facts.title, chamber, date])}. ${join([items, bills])}.`.replace(/\.\s*\.$/u, '.'),
      }
    }
  }
}

const RECORD_SECTION: Readonly<Record<ParliamentRecordFacts['kind'], ParliamentListSectionId>> = {
  bill: 'proiecte',
  vote: 'voturi',
  member: 'grupuri',
  sitting: 'stenograme',
  committee: 'comisii',
  group: 'grupuri',
  agenda: 'agenda',
}

/** The pages above a record, as its way-back line writes them (a committee's and a group's page start at Parliament). */
function pagesAbove(kind: ParliamentRecordFacts['kind'], translator: I18n): readonly BreadcrumbLevel[] {
  const { path, label } = parliamentListSection(RECORD_SECTION[kind])
  return [
    ...(kind === 'committee' || kind === 'group' ? [] : [{ name: translator._(msg`Acasă`), path: '/' }]),
    { name: translator._(msg`Parlament`), path: '/parlament' },
    { name: translator._(kind === 'group' ? msg`Grupuri` : label), path },
  ]
}

const IMAGE_SIZE = { width: 1200, height: 630 } as const

/**
 * The picture of a bill or of a final vote. Its text names the record and says nothing of what became of it: only the picture's own read
 * knows whether the record can be drawn, else the section's picture is given at the same address.
 */
function shareImageOf(facts: ParliamentRecordFacts, input: { readonly siteUrl: string; readonly title: string; readonly locale: SeoLocale; readonly lang?: 'en'; readonly translator: I18n }): RouteHeadImage | undefined {
  if (facts.kind !== 'bill' && !(facts.kind === 'vote' && facts.final)) return undefined
  const url = `${input.siteUrl.replace(/\/+$/u, '')}${facts.path}/share-image.png?${input.lang ? 'lang=en&' : ''}iv=${SHARE_IMAGE_VERSIONS[facts.kind]}`
  const alt = facts.kind === 'bill' ? input.title : `${input.translator._(msg`Vot`)}: ${join([input.translator._(CHAMBER[facts.chamber]), formatDate(facts.heldAt, input.locale)])}`
  return { url, alt, ...IMAGE_SIZE }
}

/**
 * A parliament record page's head. `view` names a tab or a filtered view of the record: such a page says
 * `noindex,follow` and names no canonical; the base page is indexed under its own address, in the response's
 * language, beside its ro/en alternates. A sitting whose words are not transcribed is not indexed either.
 */
export function buildParliamentRecordHead(input: {
  readonly facts: ParliamentRecordFacts
  readonly siteUrl: string
  readonly locale: SeoLocale
  /** English only when the page's own address says so (`shareImageLang`). */
  readonly imageLang?: 'en'
  readonly view?: MessageDescriptor | null
}) {
  const { facts, siteUrl, locale } = input
  const translator = translatorFor(locale, facts.path)
  const record = describeRecord(facts, translator, locale, Boolean(input.view))
  const view = input.view ? translator._(input.view) : null
  const indexable = !view && (facts.kind !== 'sitting' || facts.transcribed)
  return buildRouteHead({
    siteUrl,
    path: facts.path,
    locale,
    title: `${view ? `${view} — ` : ''}${record.title}${SITE_SUFFIX}`,
    description: record.description,
    indexable,
    breadcrumb: { above: pagesAbove(facts.kind, translator), name: facts.kind === 'bill' && facts.number ? facts.number : record.title },
    image: shareImageOf(facts, { siteUrl, title: record.title, locale, lang: input.imageLang, translator }),
  })
}

/** The tabs of a bill's page, by the route that draws each: the base page has none. */
export const BILL_TAB_VIEWS: Readonly<Record<string, MessageDescriptor>> = {
  '/parlament/proiecte/$billId/documente': msg`Documente`,
  '/parlament/proiecte/$billId/etape': msg`Etape`,
  '/parlament/proiecte/$billId/voturi': msg`Voturi`,
}

/** The tabs of a member's page, by the route that draws each: the base page has none. */
export const MEMBER_TAB_VIEWS: Readonly<Record<string, MessageDescriptor>> = {
  '/parlament/membri/$memberId/alegeri': msg`Alegeri`,
  '/parlament/membri/$memberId/contact': msg`Contact`,
  '/parlament/membri/$memberId/initiative': msg`Inițiative`,
  '/parlament/membri/$memberId/interese': msg`Interese`,
  '/parlament/membri/$memberId/interventii': msg`Intervenții`,
  '/parlament/membri/$memberId/intrebari': msg`Întrebări`,
  '/parlament/membri/$memberId/portret': msg`Portret`,
  '/parlament/membri/$memberId/voturi': msg`Voturi`,
}

/** A filtered or narrowed view of a record (a vote's positions, a group's term or roster filter). */
export const FILTERED_VIEW: MessageDescriptor = msg`Selecție`

/** What a record route's loader hands its head and headers (`ParliamentRecordLoad`, read structurally here). */
export type ParliamentRecordHeadLoad =
  | { readonly status: 'found'; readonly facts: ParliamentRecordFacts }
  | { readonly status: 'unlisted' | 'degraded' | 'client' }

const UNLISTED_HEAD = { meta: [{ name: 'robots', content: 'noindex,follow' }] }

/**
 * A record route's head: the record's own on the server's render (and a client navigation that found it in the
 * cache); `noindex,follow` for a page served without a record of its own (a sitting kept as source only, a standalone
 * turn); nothing for a degraded shell or a client navigation still reading, so the site's generic tags stay and no
 * canonical points anywhere.
 */
export function parliamentRecordRouteHead(input: { readonly load: unknown; readonly siteUrl: string | undefined; readonly locale: SeoLocale; readonly imageLang?: 'en'; readonly view?: MessageDescriptor | null }) {
  const load = input.load as ParliamentRecordHeadLoad | undefined
  if (load?.status === 'unlisted') return UNLISTED_HEAD
  if (load?.status !== 'found') return {}
  return buildParliamentRecordHead({ facts: load.facts, siteUrl: input.siteUrl ?? getSiteUrl(), locale: input.locale, imageLang: input.imageLang, view: input.view })
}

/**
 * A record route's headers: the public page cache, except for a degraded shell, which is a 503 no cache keeps (the
 * layout's CDN directive would otherwise outlive it). Only the record route sets them; its tabs set none, so theirs
 * never override a degraded answer.
 */
export function parliamentRecordHeaders(load: unknown): Record<string, string> {
  if ((load as ParliamentRecordHeadLoad | undefined)?.status === 'degraded') return { ...createDegradedHeaders(), 'CDN-Cache-Control': 'no-store' }
  return createPublicPageCacheHeaders({ sharedMaxAgeSeconds: 600, staleWhileRevalidateSeconds: 3600 })
}

/** The deepest match's route id: the tab on screen under a record's layout route. */
export function leafRouteId(matches: readonly { readonly routeId: string }[]): string | undefined {
  return matches[matches.length - 1]?.routeId
}

export type ParliamentListPage = 'hub' | 'voturi' | 'proiecte' | 'grupuri' | 'comisii' | 'agenda' | 'stenograme'

const LIST_PAGES: Readonly<Record<ParliamentListPage, { readonly path: string; readonly title: MessageDescriptor; readonly description: MessageDescriptor }>> = {
  hub: {
    path: '/parlament',
    title: msg`Parlamentul României: voturi, proiecte de lege și parlamentari`,
    description: msg`Voturile din Camera Deputaților și Senat, proiectele de lege, grupurile, comisiile, ordinea de zi și stenogramele, din datele publice ale Parlamentului.`,
  },
  voturi: {
    path: '/parlament/voturi',
    title: msg`Voturi în Parlament`,
    description: msg`Voturile din Camera Deputaților și Senat: rezultatul, voturile pe grupuri parlamentare și pe fiecare parlamentar.`,
  },
  proiecte: {
    path: '/parlament/proiecte',
    title: msg`Proiecte de lege în Parlament`,
    description: msg`Proiectele de lege din Camera Deputaților și Senat: stadiul, inițiatorii, etapele procedurii și voturile.`,
  },
  grupuri: {
    path: '/parlament/grupuri',
    title: msg`Grupuri parlamentare și parlamentari`,
    description: msg`Grupurile parlamentare din Camera Deputaților și Senat și membrii lor.`,
  },
  comisii: {
    path: '/parlament/comisii',
    title: msg`Comisii parlamentare`,
    description: msg`Comisiile Camerei Deputaților și ale Senatului: membri, documente și proiectele de lege în lucru.`,
  },
  agenda: {
    path: '/parlament/agenda',
    title: msg`Ordinea de zi a Parlamentului`,
    description: msg`Punctele și proiectele de lege propuse pentru ședințele Camerei Deputaților și pentru ședințele comune cu Senatul.`,
  },
  stenograme: {
    path: '/parlament/stenograme',
    title: msg`Stenogramele ședințelor Parlamentului`,
    description: msg`Stenogramele disponibile ale ședințelor Camerei Deputaților și Senatului, pe vorbitori și intervenții.`,
  },
}

/** The keys each list reads from its address; the main page reads none. Held to the lists' own schemas by a test. */
const LIST_KEYS: Readonly<Record<ParliamentListPage, readonly string[]>> = {
  hub: [],
  voturi: PARLIAMENT_VOTES_LIST_KEYS,
  proiecte: PARLIAMENT_BILLS_LIST_KEYS,
  grupuri: PARLIAMENT_MEMBERS_LIST_KEYS,
  comisii: COMMITTEES_LIST_KEYS,
  agenda: ['pagina', 'an', 'q'],
  stenograme: ['view', 'an', 'camera', 'vorbitor', 'persoana', 'from', 'to', 'q', 'disponibilitate'],
}

/**
 * Whether an address leaves a list on its page one: only the list's own keys count, and page 1 written out is page one.
 * The language, another list's key and the tag of whoever shared the link (`fbclid`, `utm_*`) change nothing the reader
 * sees. A page size is a view of its own (seo-ssr, 9 Dec 2026): `noindex,follow`, as a filter or a later page is.
 */
export function isPageOne(search: Readonly<Record<string, unknown>>, page: ParliamentListPage): boolean {
  return LIST_KEYS[page].every((key) => search[key] === undefined || (key === 'page' && Number(search[key]) === 1))
}

/**
 * The head of the parliament main page and its lists (owner, 7 Dec 2026; addresses of 9 Dec 2026): page one of each,
 * without a filter, is indexed under its own address (`/parlament`, `/parlament/voturi`, `/parlament/comisii`) — the
 * lists are Google's way to the records until a parliament sitemap exists. A filtered view, a page size or a later
 * page is crawled, not indexed, and names no canonical.
 */
export function buildParliamentListHead(input: {
  readonly page: ParliamentListPage
  readonly siteUrl: string
  readonly locale: SeoLocale
  readonly search: Readonly<Record<string, unknown>>
}) {
  const page = LIST_PAGES[input.page]
  const translator = translatorFor(input.locale, page.path)
  return buildRouteHead({
    siteUrl: input.siteUrl,
    path: page.path,
    locale: input.locale,
    title: `${translator._(page.title)}${SITE_SUFFIX}`,
    description: translator._(page.description),
    indexable: isPageOne(input.search, input.page),
  })
}

/** A group's page narrowed by its roster filters or to another term (`q`, `judet`, `legislatura`); the language is not one. */
export function isGroupViewFiltered(search: { readonly q?: unknown; readonly judet?: unknown; readonly legislatura?: unknown }): boolean {
  return [search.q, search.judet, search.legislatura].some((value) => value !== undefined && value !== '')
}
