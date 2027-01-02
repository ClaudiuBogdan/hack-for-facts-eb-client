import { z } from 'zod'
import type { InfiniteData, QueryClient } from '@tanstack/react-query'
import { isAuthRequired } from '@/lib/api/auth-required'
import type { WebMcpTool } from '@/lib/webmcp/model-context'
import { stringifyAppSearch } from '@/lib/router-search-codec'
import { LEGAL_DOMAIN_SLUGS } from '@/schemas/legal-search'
import {
  LEGAL_SEMANTIC_UNAVAILABLE_CAVEAT,
  legalActStatusSchema,
  type LegalActDetail,
  type LegalActsPage,
  type LegalActRejectedBy,
  type LegalActRepeal,
  type LegalActStatus,
  type LegalFinderSearch,
  type LegalOutlineEntry,
  type LegalResolveHit,
  type LegalSearchActHit,
  type LegalSearchResultData,
  type LegalServedForm,
} from '@/schemas/legal'
import type { LegalSearchFilter } from '../api/legal-search-api'
import { LEGAL_CHANGES_KNOWN_UNTIL } from '../lib/act-data-limit'
import { headPublication, isStatusReadInTexts, originalPortalUrl, portalAddress, webAddress } from '../lib/act-facts'
import { noticePortal } from '../lib/act-notices'
import { repealSaid } from '../lib/act-repeal'
import { finderResolverAnswer, numberNotHeld, parseExactCitation } from '../lib/legal-citation'
import { ARTICLE_TYPED_MAX, findArticles, isArticleEntry, outlineAncestors, tocLabel } from '../lib/legal-outline'
import type { LegalRenderFailure } from '../lib/legal-render-error'
import {
  isConsolidationVersion,
  isSelectableVersion,
  listedVersionDate,
  orderVersionsNewestFirst,
  shownVersionDate,
  type DefaultReadingBasis,
  type ShownVersion,
} from '../lib/legal-versions'
import { legalIssuerLabel } from '../lib/legal-vocabulary'
import { groupProvisions, type ProvisionGroup } from '../lib/search-marks'
import {
  SEARCH_CATEGORIES,
  SEARCH_STATUSES,
  SEARCH_TYPES,
  SEARCH_YEAR_MAX,
  SEARCH_YEAR_MIN,
  finderBrowseQueryKey,
  isSearchFiltered,
  repealedActsSearched,
  searchArgs,
  searchHitName,
  searchOfFilters,
  usesSummaries,
  type SearchFilters,
  type SearchStatus,
} from '../lib/search-filters'
import { findOutlineAnchor } from '../lib/tldf/nod-resolve'

/**
 * The legislation pages' WebMCP tools (browser-native, progressive enhancement: `useWebMcpTools` registers them only
 * where `document.modelContext` exists, after hydration, and unregisters them when the page unmounts).
 *
 * On the finder (`/legislation/search`):
 * - `search_legislation`: sets the question and the filters, as the page's box and filter panel do (a new history
 *   entry), and returns the new address;
 * - `get_legislation_results`: reads the answer the page shows now (at most 25 rows).
 *
 * On the act page (`/legislation/acts/$actId`):
 * - `get_legal_act`: the act, its source-reported status, its publication and the edition on screen;
 * - `get_act_provision`: one provision of the edition on screen, with a link pinned to that edition and provision.
 *
 * The readers make no request of their own: they read the page's queries and, for a provision's words, the text the
 * page has rendered. A state the page has not settled (a question in flight, a `?doc=` being resolved, a text or
 * contents loading) is `loading`, never the previous answer or another edition. Status, entry into force, publication
 * and the edition's date are separate fields, each as the page states it; nothing here rules on what law applies.
 * Names and words come from the Portal and the gazette as written, so the readers are `untrustedContentHint`.
 */

type Locale = 'ro' | 'en'

/** The most rows a reader returns. */
export const LEGISLATION_ROW_LIMIT = 25
/** The matched provisions returned under one act, and the fragments under one provision. */
const PROVISIONS_PER_ACT = 3
const FRAGMENTS_PER_PROVISION = 2
const FRAGMENT_MAX = 300
/** The most editions `get_legal_act` lists. */
export const LEGAL_EDITION_LIMIT = 25
/** Where `get_act_provision` cuts the text of a provision, in characters. */
export const PROVISION_TEXT_MAX = 2000

/** The words of a provision, cut after the limit: a mark of a repealed passage is never cut in two, and a passage left open is closed after the cut. */
function clippedProvision(text: string): string {
  if (text.length <= PROVISION_TEXT_MAX) return text
  const cut = text.slice(0, PROVISION_TEXT_MAX).replace(/\[\/?[repald]*$/u, '')
  return cut.lastIndexOf('[repealed]') > cut.lastIndexOf('[/repealed]') ? `${cut}… [/repealed]` : `${cut}…`
}
/** The most places `get_act_provision` lists for an article number the act uses more than once. */
const ARTICLE_CHOICES = 10

const NO_INPUT = z.object({}).strict()

function parse<T>(schema: z.ZodType<T>, input: unknown): T {
  const result = schema.safeParse(input ?? {})
  if (!result.success) throw new Error(`Invalid input: ${result.error.issues.map((issue) => `${issue.path.join('.') || 'input'} ${issue.message}`).join('; ')}`)
  return result.data
}

const jsonSchema = (schema: z.ZodType) => z.toJSONSchema(schema, { io: 'input' }) as Readonly<Record<string, unknown>>
const NO_INPUT_SCHEMA = jsonSchema(NO_INPUT)

/** An on-site address: the path, then the search as the router writes it (a path or id that reads as a number is quoted). */
function siteAddress(siteUrl: string, path: string, search: Readonly<Record<string, unknown>>): string {
  const named = Object.fromEntries(Object.entries(search).filter(([, value]) => value !== undefined))
  return `${siteUrl}${path}${Object.keys(named).length > 0 ? stringifyAppSearch(named) : ''}`
}

/**
 * The `lang` an on-site link carries: the language the address names (`?lang=ro` or `?lang=en`) is kept as it is;
 * with none named, an English reader's links say English, and a Romanian reader's say nothing (the site's default).
 */
export function linkLang(addressLang: Locale | null | undefined, locale: Locale): Locale | undefined {
  return addressLang ?? (locale === 'en' ? 'en' : undefined)
}

function actAddress(siteUrl: string, lang: Locale | undefined, actId: string, search: { readonly doc?: string | undefined; readonly nod?: string | undefined } = {}): string {
  return siteAddress(siteUrl, `/legislation/acts/${encodeURIComponent(actId)}`, { doc: search.doc, nod: search.nod, lang })
}

/**
 * Where the act's status comes from: a text that repeals the act or rejects it; the reading of the texts that name it, which found no
 * whole repeal in force (the status then rests on its recorded changes); or the links between acts and the Portal's
 * marks, on legal_v2 read from the previous corpus where that corpus holds the act.
 */
function statusOrigin(act: LegalActDetail) {
  if (act.dataSource === 'legal') return 'legal-corpus' as const
  if (act.bridgedFields.includes('status')) return 'bridged-from-previous-corpus' as const
  if (act.rejectedBy || repealSaid(act.repeal, act.status) === 'happened') return 'stated-in-legal-text' as const
  return isStatusReadInTexts(act) ? ('reviewed-against-legal-texts' as const) : ('not-held' as const)
}

/** The act's whole repeal, as the page says it beside the status: past or still ahead, and by which act; null when it says none. */
function repealOut(repeal: LegalActRepeal | null | undefined, status: LegalActStatus | null, siteUrl: string, lang: Locale | undefined) {
  const said = repealSaid(repeal, status)
  if (!repeal || said === null) return null
  return { state: said === 'happened' ? ('repealed' as const) : ('repeal-ahead' as const), from: repeal.from, by: repeal.by === null ? null : { citation: repeal.by.name, url: actAddress(siteUrl, lang, repeal.by.actId) } }
}

/** The law by which Parliament rejected this ordinance: out of force, and not repealed. Null for every other act. */
const rejectedByOut = (law: LegalActRejectedBy | null | undefined, siteUrl: string, lang: Locale | undefined) =>
  law ? { citation: law.name, url: actAddress(siteUrl, lang, law.actId) } : null

const issuerOf = (slug: string | null) => (slug === null ? null : { slug, label: legalIssuerLabel(slug) })

/** A fragment as the page prints it: the engine's `<em>` marks dropped, the words kept, cut to a few lines. */
const fragmentText = (fragment: string) => {
  const text = fragment.replace(/<\/?em>/gu, '').replace(/\s+/gu, ' ').trim()
  return text.length > FRAGMENT_MAX ? `${text.slice(0, FRAGMENT_MAX)}…` : text
}

const servedFormOf = (form: LegalServedForm) => ({
  documentId: form.documentId ?? null,
  kind: form.versionKind ?? null,
  date: form.versionDate ?? null,
  unofficialConsolidation: isConsolidationVersion({ versionKind: form.versionKind ?? '', caveat: form.caveat ?? null, portalLabelRaw: form.portalLabelRaw ?? null, portalLabelDate: form.portalLabelDate ?? null }),
  portalNote: form.portalLabelRaw ?? null,
  portalNoteDate: form.portalLabelDate ?? null,
})

// ── the finder ────────────────────────────────────────────────────────────────

/** The finder's answer to its question, as its query holds it now. */
export type FinderAnswerRead =
  | { readonly status: 'pending' }
  | { readonly status: 'error' }
  /** `stale`: the previous question's answer, still on screen (faded) while this one is read. */
  | { readonly status: 'ready'; readonly data: LegalSearchResultData; readonly stale: boolean }

/** The act list the finder shows for filters with no question, read from its query in the cache. */
export type FinderBrowseRead =
  | { readonly status: 'pending' }
  | { readonly status: 'error'; readonly signInRequired: boolean }
  | { readonly status: 'ready'; readonly firstPage: LegalActsPage; readonly morePages: boolean }

export type LegislationFinderToolsContext = {
  readonly siteUrl: string
  readonly locale: Locale
  /** The language the address names (`?lang=`), kept on the links the tools return; null when it names none. */
  readonly addressLang?: Locale | null
  /** The page's address when a tool runs (path and search). */
  readonly readHref: () => string
  /** The question in the address, trimmed ('' for none). */
  readonly q: string
  readonly filters: SearchFilters
  /** The box holds a text longer than a question can be: the page says so in the place of any answer or list. */
  readonly textTooLong?: boolean
  readonly answer: FinderAnswerRead
  readonly resolveHits: readonly LegalResolveHit[]
  /** The resolver has not answered this question yet and the page still waits for it. */
  readonly resolving: boolean
  /** The resolver answered this question; false while it is read and after it failed. */
  readonly resolved: boolean
  readonly readBrowse: () => FinderBrowseRead
  /** Writes the finder's address as its own controls do (a new history entry); resolves to the new path and search. */
  readonly navigate: (search: LegalFinderSearch) => Promise<string>
}

/**
 * The finder's act list (filters, no question) as its query holds it in the cache: no request of its own. As the page
 * does, a failed read is an error unless only a next page failed, and a refusal is the sign-in gate.
 */
export function readFinderBrowse(queryClient: QueryClient, filter: LegalSearchFilter): FinderBrowseRead {
  const state = queryClient.getQueryState<InfiniteData<LegalActsPage, string | null>>(finderBrowseQueryKey(filter))
  if (state === undefined) return { status: 'pending' }
  const nextPageFailed = state.fetchMeta?.fetchMore?.direction === 'forward'
  if (state.status === 'error' && !nextPageFailed) return { status: 'error', signInRequired: isAuthRequired(state.error) }
  const pages = state.data?.pages ?? []
  const first = pages[0]
  if (first === undefined) return { status: 'pending' }
  return { status: 'ready', firstPage: first, morePages: pages.length > 1 || first.endCursor !== null }
}

const FINDER_STATUSES = ['default', 'all', ...SEARCH_STATUSES] as const

/** `search_legislation`'s input. Exported for its tests and the agent guide's examples. */
export const LegislationSearchInput = z
  .object({
    q: z
      .string()
      .trim()
      .min(1)
      .max(400)
      .optional()
      .describe('The question, as typed in the page’s box: a citation ("Legea 98/2016", "OUG 57/2019"), a name ("Codul civil") or words from the text ("concediu de odihnă"). Left out: no question.'),
    status: z
      .enum(FINDER_STATUSES)
      .optional()
      .describe('Act status as the source reports it. default (when left out): without repealed and out-of-force acts, unless q is exactly one citation with no other filter; all: every act; or one status by name.'),
    types: z.array(z.enum(SEARCH_TYPES)).min(1).max(SEARCH_TYPES.length).optional().describe('Act types, for example ["lege", "oug"].'),
    yearFrom: z.number().int().min(SEARCH_YEAR_MIN).max(SEARCH_YEAR_MAX).optional().describe('First year of the act, inclusive, for example 2015.'),
    yearTo: z.number().int().min(SEARCH_YEAR_MIN).max(SEARCH_YEAR_MAX).optional().describe('Last year of the act, inclusive; not before yearFrom.'),
    domains: z.array(z.enum(LEGAL_DOMAIN_SLUGS)).min(1).max(LEGAL_DOMAIN_SLUGS.length).optional().describe('Domains from the automated summaries, for example ["fiscal-si-bugetar"]. Acts without a summary are left out.'),
    categories: z.array(z.enum(SEARCH_CATEGORIES)).min(1).max(SEARCH_CATEGORIES.length).optional().describe('Document categories from the automated summaries. Acts without a summary are left out.'),
    penaltiesMentioned: z.literal(true).optional().describe('Only acts whose automated summary mentions penalties.'),
  })
  .strict()
  .refine((input) => input.yearFrom === undefined || input.yearTo === undefined || input.yearFrom <= input.yearTo, {
    path: ['yearTo'],
    message: 'must not be before yearFrom',
  })
export type LegislationSearchInputData = z.infer<typeof LegislationSearchInput>
const SEARCH_INPUT_SCHEMA = jsonSchema(LegislationSearchInput)

/** The tool's input as the finder's filters: every filter not given is off, as the page's panel writes them. */
export function finderFiltersOf(input: LegislationSearchInputData): SearchFilters {
  const stare: SearchStatus = input.status === undefined || input.status === 'default' ? 'implicit' : input.status === 'all' ? 'toate' : input.status
  return {
    tip: [...(input.types ?? [])].sort(),
    stare,
    from: input.yearFrom ?? null,
    to: input.yearTo ?? null,
    domeniu: [...(input.domains ?? [])].sort(),
    categorie: [...(input.categories ?? [])].sort(),
    sanctiuni: input.penaltiesMentioned === true,
  }
}

/** The finder's filters in the tool's words. */
function filtersOut(filters: SearchFilters) {
  return {
    status: filters.stare === 'implicit' ? 'default' : filters.stare === 'toate' ? 'all' : filters.stare,
    types: filters.tip,
    yearFrom: filters.from,
    yearTo: filters.to,
    domains: filters.domeniu,
    categories: filters.categorie,
    penaltiesMentioned: filters.sanctiuni,
  }
}

const hintedStatus = (hint: string | null): LegalActStatus | null => {
  const parsed = legalActStatusSchema.safeParse(hint)
  return parsed.success ? parsed.data : null
}

export function buildLegislationFinderTools(context: LegislationFinderToolsContext): readonly WebMcpTool[] {
  const { siteUrl, locale, q, filters } = context
  const lang = linkLang(context.addressLang, locale)
  const actUrl = (actId: string, search?: { readonly doc?: string; readonly nod?: string }) => actAddress(siteUrl, lang, actId, search)

  const provisionsOut = (actId: string, groups: readonly ProvisionGroup[]) =>
    groups.slice(0, PROVISIONS_PER_ACT).map((group) => ({
      label: group.label,
      path: group.nodePath,
      documentId: group.documentId,
      // The page's own link: the provision in the edition the engine matched (`?doc=…&nod=…`).
      url: group.nodePath === null ? null : actUrl(actId, { doc: group.documentId, nod: group.nodePath }),
      fragments: group.fragments.slice(0, FRAGMENTS_PER_PROVISION).map(fragmentText),
      edition: group.servedForm ? servedFormOf(group.servedForm) : null,
    }))

  const actRow = (hit: LegalSearchActHit, groups: readonly ProvisionGroup[]) => ({
    actId: hit.act.actId,
    citation: searchHitName(hit),
    reportedStatus: hit.act.status,
    year: hit.act.actYear,
    issuer: issuerOf(hit.act.issuerSlug),
    citedBy: hit.act.inDegree,
    automatedDescription: hit.description,
    url: actUrl(hit.act.actId),
    matchedProvisions: provisionsOut(hit.act.actId, groups),
    matchedProvisionsTotal: groups.length,
  })

  const candidateOf = (hit: LegalResolveHit) => ({ actId: hit.value, label: hit.label, reportedStatus: hintedStatus(hit.hint), url: actUrl(hit.value) })

  const searchAnswer = () => {
    const answer = context.answer
    if (answer.status === 'error') return { status: 'error' as const }
    // The previous question's answer stays on screen while this one is read: it is not this question's answer.
    if (answer.status === 'pending' || answer.stale) return { status: 'loading' as const }
    const narrowed = Object.keys(searchArgs(filters).filter).length > 0
    // A citation's answer waits for the resolver, as the page does.
    if (!narrowed && context.resolving && parseExactCitation(q) !== null) return { status: 'loading' as const }
    const result = answer.data
    const acts = result.acts
    const { named, only, lead } = finderResolverAnswer({ q, hits: context.resolveHits, narrowed, stale: false })
    const leadHit = lead === null ? null : (acts.find((hit) => hit.act.actId === lead.value) ?? null)
    const rest = lead === null ? acts : acts.filter((hit) => hit.act.actId !== lead.value)
    const provisionsOf = (actId: string) => groupProvisions(result.sections.filter((section) => section.actId === actId))
    const placed = new Set([...acts.map((hit) => hit.act.actId), ...(lead === null ? [] : [lead.value])])
    const loose = [...new Set(result.sections.map((section) => section.actId))]
      .filter((actId) => !placed.has(actId))
      .map((actId) => ({ actId, citation: result.sections.find((section) => section.actId === actId && section.actCitation)?.actCitation ?? null, groups: provisionsOf(actId) }))
      .filter((one) => one.groups.length > 0)
    const shown = new Set([...acts.map((hit) => hit.act.actId), ...loose.map((one) => one.actId)])
    const choose = named.length >= 2 && named.some((one) => !shown.has(one.value))
    const maybe = only !== null && lead === null && acts.length === 0 && loose.length === 0 ? only : null
    const leadGroups = lead === null ? [] : provisionsOf(lead.value)

    const reach = result.engine === 'opensearch' ? (result.degraded ? 'partial' : 'text') : 'names'
    const rows = [
      ...rest.map((hit) => actRow(hit, provisionsOf(hit.act.actId))),
      ...loose.map((one) => ({
        actId: one.actId,
        citation: one.citation,
        reportedStatus: null,
        year: null,
        issuer: null,
        citedBy: null,
        automatedDescription: null,
        url: actUrl(one.actId),
        matchedProvisions: provisionsOut(one.actId, one.groups),
        matchedProvisionsTotal: one.groups.length,
      })),
    ]
    // What the page shows, in its order: rows; else the act a citation names (its card stands above whatever the search
    // itself says, empty or unloaded); else the resolver's acts to pick from; else matches the engine could not load
    // (an answer, not an absence); else nothing found.
    const outcome =
      rows.length > 0
        ? ('matches' as const)
        : lead !== null
          ? ('lead-only' as const)
          : choose || maybe !== null
            ? ('resolver-candidates-only' as const)
            : result.unhydratedHits > 0
              ? ('matches-not-loaded' as const)
              : ('no-matches' as const)
    return {
      status: 'ready' as const,
      outcome,
      // The question is one citation and no act on this site carries it: missing from the site's data, not proof that no such act exists.
      citedActMissingFromData: numberNotHeld({ q, hits: context.resolved ? context.resolveHits : null, acts, unhydratedHits: result.unhydratedHits, narrowed, stale: false }),
      // As the page says above its list: the statuses below may miss a later repeal or amendment.
      changesMayBeMissingAfter: LEGAL_CHANGES_KNOWN_UNTIL,
      // Matches the engine found but could not load (the page then says so); 0 when none.
      unloadedMatches: result.unhydratedHits,
      search: {
        engine: result.engine,
        searched: reach === 'text' ? 'numbers-names-titles-and-text' : reach === 'names' ? 'numbers-and-names' : 'partial',
        semanticSearch: result.caveats.includes(LEGAL_SEMANTIC_UNAVAILABLE_CAVEAT) ? 'unavailable' : 'not-reported',
        degraded: result.degraded,
        indexAsOf: result.asOf,
        totalMatches: result.actsTotal,
        totalIsLowerBound: result.actsTotal !== null && !result.totalsExhaustive,
        serverCaveats: result.caveats.filter((caveat) => caveat !== LEGAL_SEMANTIC_UNAVAILABLE_CAVEAT),
        // Every status asked for, the repealed ones by name, or one citation with no filter whose act is held: the server
        // answers that one from its numbers (`postgres`). For a number it does not hold it searches the words
        // (`opensearch`), without repealed acts.
        repealedActsIncluded:
          filters.stare === 'toate' || filters.stare === 'abrogat' || (filters.stare === 'implicit' && result.engine === 'postgres' && repealedActsSearched(q, filters)),
      },
      lead:
        lead === null
          ? null
          : {
              actId: lead.value,
              citation: leadHit !== null ? searchHitName(leadHit) : lead.label,
              reportedStatus: leadHit !== null ? leadHit.act.status : hintedStatus(lead.hint),
              repeal: leadHit !== null ? repealOut(leadHit.repeal, leadHit.act.status, siteUrl, lang) : null,
              rejectedBy: rejectedByOut(leadHit?.rejectedBy, siteUrl, lang),
              url: actUrl(lead.value),
              matchedProvisions: provisionsOut(lead.value, leadGroups),
            },
      // Several acts under one citation or name that the rows do not all show: the page asks the reader to pick.
      candidates: choose ? named.map(candidateOf) : [],
      possibleMatch: maybe === null ? null : candidateOf(maybe),
      rows: rows.slice(0, LEGISLATION_ROW_LIMIT),
      rowsOnPage: rows.length,
      truncated: rows.length > LEGISLATION_ROW_LIMIT,
    }
  }

  const browseAnswer = () => {
    const read = context.readBrowse()
    if (read.status === 'pending') return { status: 'loading' as const }
    if (read.status === 'error') return { status: read.signInRequired ? ('sign-in-required' as const) : ('error' as const) }
    const items = read.firstPage.items
    return {
      status: 'ready' as const,
      outcome: items.length === 0 ? ('no-matches' as const) : ('matches' as const),
      order: 'most-cited-first' as const,
      changesMayBeMissingAfter: LEGAL_CHANGES_KNOWN_UNTIL,
      totalActs: read.firstPage.totalCount,
      rows: items.slice(0, LEGISLATION_ROW_LIMIT).map((act) => ({
        actId: act.actId,
        citation: searchHitName({ act, name: act.name }),
        reportedStatus: act.status,
        year: act.actYear,
        issuer: issuerOf(act.issuerSlug),
        citedBy: act.inDegree,
        url: actUrl(act.actId),
      })),
      // Later pages are for signed-in visitors on the page; this reader returns the first page only.
      laterPages: read.morePages ? ('not-returned' as const) : ('none' as const),
    }
  }

  return [
    {
      name: 'search_legislation',
      title: 'Search Romanian legislation',
      description:
        'Sets the question and filters of the legislation finder (/legislation/search), as its search box and filter panel do, and returns the new address. Filters not given are turned off. With filters and no q the page lists the acts they hold, most cited first; with neither it shows examples. status default leaves out repealed and out-of-force acts, unless q is exactly one citation with no other filter. Domains, categories and penaltiesMentioned come from automated summaries.',
      inputSchema: SEARCH_INPUT_SCHEMA,
      execute: async (input) => {
        const asked = parse(LegislationSearchInput, input)
        const next = finderFiltersOf(asked)
        const href = await context.navigate({ q: asked.q, ...searchOfFilters(next) })
        return {
          url: `${siteUrl}${href}`,
          question: asked.q ?? null,
          filters: filtersOut(next),
          shows: asked.q !== undefined ? 'search-results' : isSearchFiltered(next) ? 'filtered-act-list' : 'examples',
        }
      },
    },
    {
      name: 'get_legislation_results',
      title: 'Legislation finder results',
      description:
        'Reads the answer the legislation finder shows now: the act a citation names, then up to 25 listed acts in page order with source-reported status (null when unknown), automated description, matched provisions and on-site links, and how the search ran (engine, reach, totals, caveats). loading while the page reads or still shows a previous answer. A filtered list without a question returns its first page only. no-matches is not evidence that a provision does not exist.',
      inputSchema: NO_INPUT_SCHEMA,
      annotations: { readOnlyHint: true, untrustedContentHint: true },
      execute: async (input) => {
        parse(NO_INPUT, input)
        const base = {
          url: `${siteUrl}${context.readHref()}`,
          question: q.length > 0 ? q : null,
          filters: filtersOut(filters),
          filtersUseAutomatedSummaries: usesSummaries(filters),
        }
        if (context.textTooLong) return { ...base, question: null, mode: 'none', status: 'text-too-long' }
        if (q.length > 0) return { ...base, mode: 'search', ...searchAnswer() }
        if (isSearchFiltered(filters)) return { ...base, mode: 'filtered-act-list', ...browseAnswer() }
        return { ...base, mode: 'none', status: 'no-question' }
      },
    },
  ]
}

// ── the act page ──────────────────────────────────────────────────────────────

/** The text of the edition the reader reads, as the page holds it now. */
export type ActTextRead =
  /** An old Portal page id in `?doc=` is being resolved: no edition is read yet. */
  | { readonly status: 'resolving' }
  /** No edition with text to show. */
  | { readonly status: 'none' }
  | { readonly status: 'loading' }
  | { readonly status: 'failed'; readonly failure: Pick<LegalRenderFailure, 'kind' | 'renderStatus' | 'retryable'> }
  /** `parts`: a long text's parts (they load as the reader goes); null for a text served whole. */
  | { readonly status: 'ready'; readonly parts: number | null }

/** A provision's words as the page renders them, the Portal's amendment notes inside it left out and counted. */
export type RenderedProvision = {
  readonly text: string
  readonly notesOmitted: number
  /**
   * What of it the page marks as repealed: all of it (also when a block that holds it is), or passages of it (each marked
   * in `text`). `no-mark`: the page carries no such mark, which does not say that the provision is in force.
   */
  readonly repealMark: 'whole' | 'in-part' | 'no-mark'
  /** The block is one of the Portal's notes, or stands in one: not the law's words. */
  readonly isNote: boolean
}

export type LegalActToolsContext = {
  readonly siteUrl: string
  readonly locale: Locale
  /** The language the address names (`?lang=`), kept on the links the tools return; null when it names none. */
  readonly addressLang?: Locale | null
  readonly act: LegalActDetail
  /** `?doc=` and `?nod=` as the address gives them. */
  readonly requestedDoc: string | null
  readonly requestedNod: string | null
  /** How the page took `?doc=`: none asked, one of the act's editions, being resolved, or refused (not this act's). */
  readonly docRequest: 'none' | 'own' | 'resolving' | 'refused'
  /** The edition the reader reads (null while a `?doc=` resolves, or when no edition has text). */
  readonly documentId: string | null
  readonly defaultReading: { readonly documentId: string | null; readonly basis: DefaultReadingBasis }
  /**
   * The edition on screen, with the render's served form laid over it; null while none is. While the text loads it
   * is the version list's metadata for the edition asked for, not yet a rendered one: see `renderedDocumentId`.
   */
  readonly shown: ShownVersion | null
  /** The edition the text render actually served (its served form's id, else the render's document id); null until a render succeeded. */
  readonly renderedDocumentId: string | null
  readonly text: ActTextRead
  /** Whether the text on the page is its settled answer at this very moment: `text` follows only when the page is drawn. */
  readonly textSettled: () => boolean
  readonly outline: { readonly status: 'loading' | 'ready' | 'failed'; readonly entries: readonly LegalOutlineEntry[] }
  /** The page says the `?nod=` it was given is not in this text. */
  readonly nodMissed: boolean
  /** The act is open to quoting, as the route's loader says: the provision tool is offered on no other. */
  readonly quotable: boolean
  /** The words of the block at a path in the text on screen; null when that block is not rendered. */
  readonly readRendered: (path: string) => RenderedProvision | null
}

/** `get_act_provision`'s input. Exported for its tests and the agent guide's examples. */
export const ActProvisionInput = z
  .object({
    article: z
      .string()
      .trim()
      .min(1)
      .max(ARTICLE_TYPED_MAX)
      .optional()
      .describe('An article number as the act numbers it: "5", "8^1" (article 8 index 1) or "art. 8¹". Looked up in the shown edition’s contents.'),
    nod: z
      .string()
      .trim()
      .min(1)
      .max(200)
      .optional()
      .describe('A provision path in the shown edition, as the page’s links carry it in ?nod= (for example "1.10"). A path below a heading, such as a paragraph, is accepted.'),
  })
  .strict()
  .refine((input) => (input.article === undefined) !== (input.nod === undefined), { path: ['article'], message: 'give exactly one of article or nod' })
const PROVISION_INPUT_SCHEMA = jsonSchema(ActProvisionInput)

export function buildLegalActTools(context: LegalActToolsContext): readonly WebMcpTool[] {
  const { siteUrl, locale, act } = context
  const lang = linkLang(context.addressLang, locale)
  const actUrl = (search?: { readonly doc?: string; readonly nod?: string }) => actAddress(siteUrl, lang, act.actId, search)
  // A link pinned to an edition only when the page takes it back as this act's own (`?doc=` of one of its documents).
  const pinnable = (documentId: string | null) => (documentId !== null && act.documents.some((doc) => doc.documentId === documentId) ? documentId : undefined)
  const shownId = () => context.shown?.documentId ?? context.documentId

  /**
   * The edition a provision may be cited from: the one the render served, the one the reader asked the render for, and
   * one of this act's own documents (so a link can pin it). Null otherwise: no quote and no link then.
   */
  const citableEdition = () => {
    const served = context.renderedDocumentId
    return context.text.status === 'ready' && served !== null && served === context.documentId ? (pinnable(served) ?? null) : null
  }

  const editionOut = () => {
    const shown = context.shown
    return {
      request: { doc: context.requestedDoc, state: context.docRequest },
      shown:
        shown === null || context.text.status === 'resolving' || context.text.status === 'none'
          ? null
          : {
              documentId: shown.documentId,
              kind: shown.versionKind,
              date: shownVersionDate(act, shown),
              // A consolidation is named by the date of the Portal's own note; any other edition by its own date.
              dateIs: isConsolidationVersion(shown) && shown.portalLabelDate !== null ? 'portal-consolidation-date' : 'edition-date',
              unofficialConsolidation: isConsolidationVersion(shown),
              portalNote: shown.portalLabelRaw,
              // The page's default reading (after a refused ?doc=, the default it shows beside its notice), or the
              // edition the address asked for.
              selection:
                context.docRequest === 'refused'
                  ? 'default-after-refused-request'
                  : context.documentId !== null && context.documentId === context.defaultReading.documentId
                    ? 'site-default'
                    : 'requested',
              defaultBasis: context.defaultReading.basis,
              // True only once the text render served this very edition; false while the version list's metadata
              // stands in for it (the text loading, failed, or served under another id), and while the text shown is
              // asked for again.
              rendered: context.text.status === 'ready' && context.renderedDocumentId === shown.documentId,
              // This edition's own Portal page only: never the act's, which may be another edition's (`portalUrl` on the act).
              portalUrl: portalAddress(shown.sourceUrl),
              url: pinnable(shown.documentId) === undefined ? null : actUrl({ doc: shown.documentId }),
            },
      serverDefaultBasis: act.defaultBasis,
      newerFormsWithoutText: act.newerNotAvailable,
    }
  }

  const textOut = () => {
    const text = context.text
    if (text.status === 'failed') return { status: 'failed' as const, failure: { kind: text.failure.kind, renderStatus: text.failure.renderStatus ?? null, retryable: text.failure.retryable } }
    if (text.status === 'ready') return { status: 'ready' as const, parts: text.parts }
    return { status: text.status }
  }

  const actFacts = () => {
    const publication = headPublication(act)
    const ordered = orderVersionsNewestFirst(act.documents)
    const onScreen = shownId()
    const entries = context.outline.entries
    return {
      status: 'ready',
      url: actUrl(),
      act: {
        actId: act.actId,
        citation: act.displayCitation,
        type: act.actType,
        number: act.actNumber,
        year: act.actYear,
        issuer: issuerOf(act.issuerSlug),
        dataSource: act.dataSource,
      },
      // Where the status comes from (`statusOrigin`).
      reportedStatus: {
        value: act.status,
        origin: statusOrigin(act),
        contradictedAbrogations: act.statusEvidence?.contradictedAbrogations ?? null,
        repeal: repealOut(act.repeal, act.status, siteUrl, lang),
        rejectedBy: rejectedByOut(act.rejectedBy, siteUrl, lang),
      },
      // Set when the page leaves out the act's summary, status, days, links and text: `several_acts` means several different
      // acts are held under this number, and the editions and gazette issues below belong to different ones.
      factsWithheld: act.withheldReason ?? null,
      // As the page says beside the status and the text: a repeal or an amendment published after this day may be
      // missing from both; null when the data is current.
      changesMayBeMissingAfter: LEGAL_CHANGES_KNOWN_UNTIL,
      // As the head states it („Intrare în vigoare"); null when the page states none.
      entryIntoForce: act.entryIntoForce,
      // The publication the head states: the proven issue, the one sure gazette match, or the Portal's own masthead line.
      publication:
        publication === null
          ? null
          : {
              gazette: 'Monitorul Oficial',
              issueNumber: publication.issueNumber,
              part: publication.partCode,
              issueDate: publication.issueDate,
              basis: publication.basis,
              gazetteUrl: webAddress(publication.pdfUrl),
              portalUrl: originalPortalUrl(act, publication.issueDate),
            },
      // Matches the record lists as probable only, the proven issue's own aside; the head states none of them.
      probableGazetteMatches: act.gazettePublications.filter(
        (pub) => !(pub.resolution === 'unique' && pub.issueNumber !== null) && (act.gazetteLink === null || pub.moIssueId !== act.gazetteLink.moIssueId),
      ).length,
      portalUrl: portalAddress(act.officialTextUrl),
      // The server's notices about the act's text against the Portal, in the order served, each as the page says it:
      // the Portal's label as served, the newest listed date, the count; the act's Portal page only when it is the
      // official Portal's public page. The act's facts, so `get_act_provision`'s edition carries none.
      notices: act.notices.map((notice) => ({
        kind: notice.kind,
        portalUrl: noticePortal(notice),
        newestListedDate: notice.newestListedDate,
        newestListedLabel: notice.newestListedLabel,
        newerVersions: notice.newerVersions,
      })),
      edition: editionOut(),
      text: textOut(),
      contents: { status: context.outline.status, entries: entries.length, articles: entries.filter(isArticleEntry).length },
      provisionRequest:
        context.requestedNod === null
          ? null
          : { nod: context.requestedNod, state: context.docRequest === 'refused' ? 'ignored-with-refused-doc' : context.nodMissed ? 'not-found' : 'requested' },
      editions: {
        total: ordered.length,
        rows: ordered.slice(0, LEGAL_EDITION_LIMIT).map((doc) => ({
          documentId: doc.documentId,
          kind: doc.versionKind,
          date: listedVersionDate(doc),
          unofficialConsolidation: isConsolidationVersion(doc),
          textOnSite: isSelectableVersion(doc),
          onScreen: doc.documentId === onScreen,
          url: isSelectableVersion(doc) ? actUrl({ doc: doc.documentId }) : null,
          portalUrl: portalAddress(doc.sourceUrl),
        })),
        truncated: ordered.length > LEGAL_EDITION_LIMIT,
      },
    }
  }

  const provision = (asked: z.infer<typeof ActProvisionInput>) => {
    // The address asked for an edition the page refused: the default it shows beside its notice is not the edition
    // asked for, so nothing is quoted under that request, whatever is rendered.
    if (context.docRequest === 'refused') return { status: 'edition-refused', request: { doc: context.requestedDoc }, edition: editionOut() }
    const text = context.text
    if (text.status === 'resolving' || text.status === 'loading') return { status: 'loading' }
    if (text.status === 'none' || text.status === 'failed') return { status: 'text-unavailable', text: textOut(), edition: editionOut() }
    if (!context.textSettled()) return { status: 'loading' }
    // A citation needs its edition: the render served another id than the one asked for, or one that is not this
    // act's own document (no link can pin it). No quote and no link with a bare `nod`.
    const edition = citableEdition()
    if (edition === null) return { status: 'edition-unverified', edition: editionOut() }
    if (context.outline.status === 'loading') return { status: 'loading' }
    const entries = context.outline.entries
    const placeOf = (entry: LegalOutlineEntry) => outlineAncestors(entries, entry.path).map(tocLabel)
    let entry: LegalOutlineEntry | null
    let path: string
    if (asked.article !== undefined) {
      if (context.outline.status === 'failed') return { status: 'contents-unavailable', asked, edition: editionOut() }
      const found = findArticles(entries, asked.article)
      if (found.length === 0) return { status: 'not-found', asked, edition: editionOut(), articlesInContents: entries.filter(isArticleEntry).length }
      // The same number in several places (an annex restarting its numbering): the choices, each by its path.
      if (found.length > 1) {
        return {
          status: 'ambiguous',
          asked,
          choices: found.slice(0, ARTICLE_CHOICES).map((one) => ({ nod: one.path, label: tocLabel(one), within: placeOf(one) })),
          choicesTotal: found.length,
          edition: editionOut(),
        }
      }
      entry = found[0] ?? null
      path = entry?.path ?? ''
    } else {
      path = asked.nod ?? ''
      entry = findOutlineAnchor(path, entries)
    }
    const rendered = context.readRendered(path)
    if (entry === null && rendered === null) return { status: 'not-found', asked, edition: editionOut() }
    if (rendered?.isNote) return { status: 'portal-note', asked, edition: editionOut() }
    const own = entry !== null && entry.path === path
    // Found only through a heading above it, and its own block is not on the page: the path itself is not verified,
    // and the heading's words are not the passage asked for.
    if (!own && rendered === null) return { status: 'path-not-verified', asked, nearestHeading: entry === null ? null : { nod: entry.path, label: tocLabel(entry) }, edition: editionOut() }
    return {
      status: 'ready',
      citation: {
        act: act.displayCitation,
        provision: own && entry !== null ? tocLabel(entry) : null,
        path,
        // The headings above it, outermost first; for a path below a heading, that heading last.
        within: entry === null ? [] : [...placeOf(entry), ...(own ? [] : [tocLabel(entry)])],
      },
      edition: editionOut(),
      url: actUrl({ doc: edition, nod: path }),
      // The words the page renders for that block; null when its part of a long text is not loaded yet.
      text: rendered === null ? null : clippedProvision(rendered.text),
      textState: rendered === null ? 'not-loaded' : rendered.text.length > PROVISION_TEXT_MAX ? 'truncated' : 'whole',
      textChars: rendered?.text.length ?? null,
      changesMayBeMissingAfter: LEGAL_CHANGES_KNOWN_UNTIL,
      amendmentNotesOmitted: rendered?.notesOmitted ?? null,
      // Of the whole provision, also when `text` is cut; null when it is not loaded.
      repealMark: rendered?.repealMark ?? null,
    }
  }

  return [
    {
      name: 'get_legal_act',
      title: 'Legal act and the edition shown',
      description:
        'Reads the act this page shows: citation, type, issuer, its derived status (null when unknown), the date after which changes may be missing, the entry-into-force date and Monitorul Oficial publication the page states, Portal Legislativ links and notices, and the edition on screen (kind, date, unofficial or not, default or asked for, a refused ?doc=). Lists up to 25 editions, with on-site links for those that have text here. Text and contents states: loading, ready, failed or none.',
      inputSchema: NO_INPUT_SCHEMA,
      annotations: { readOnlyHint: true, untrustedContentHint: true },
      execute: async (input) => {
        parse(NO_INPUT, input)
        return actFacts()
      },
    },
    ...(context.quotable ? [{
      name: 'get_act_provision',
      title: 'Provision of the edition shown',
      description:
        'Quotes one provision of the edition shown, by article number ("5", "8^1") or ?nod= path: its label if it is a heading, the headings above it, a link pinned to edition and provision, its words (cut after 2,000 characters; Portal amendment notes left out). repealMark is whole, in-part (passages in [repealed]…[/repealed]) or no-mark, which does not mean in force. Both are null until loaded. A number used twice returns its places. A refused ?doc= and an unverified edition or path are not quoted.',
      inputSchema: PROVISION_INPUT_SCHEMA,
      annotations: { readOnlyHint: true, untrustedContentHint: true },
      execute: async (input: unknown) => provision(parse(ActProvisionInput, input)),
    }] : []),
  ]
}
