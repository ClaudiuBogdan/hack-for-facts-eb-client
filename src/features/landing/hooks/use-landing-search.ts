import { isSearchInputError } from '@/features/entity-search/api/search-input-error'
import { useLingui } from '@lingui/react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { parseAppSearch } from '@/lib/router-search-codec'
import { Analytics } from '@/lib/analytics'
import { searchEntitiesLive } from '@/features/entity-search/api/entity-search-api.live'
import { LAW_ROWS, lawSearchText, searchLawsLive } from '@/features/landing/api/law-search'
import { useDebouncedValue } from '@/lib/hooks/useDebouncedValue'
import { loadUatSearchDirectory } from '@/features/landing/lib/uat-search-directory-loader'
import type { EntitySearchHit } from '@/schemas/entity-search'
import { absorbTriggers, loadEntityTagVocabulary, searchFilterInput, suggestFilters, tagSearchFilters } from '@/features/landing/lib/search-filters'
import type { SearchFilter } from '@/features/landing/lib/search-filters'
import { MIN_QUERY_CHARS } from '@/features/landing/lib/search-limits'
import { rankUatSearchHits, uatLookupQuery } from '@/features/landing/lib/uat-search-ranking'

/** A search the server made in another form (PRJ-NZ93): the text it was asked for, and the words it searched. */
export type SecondTry = { readonly typed: string; readonly searched: string }

export type SearchStatus =
  | { readonly kind: 'idle' }
  /** Chips and nothing typed. The server answers a blank query with nothing, so the field asks for a name. */
  | { readonly kind: 'scoped' }
  | { readonly kind: 'short'; readonly remaining: number }
  | { readonly kind: 'pending' }
  | { readonly kind: 'loading' }
  /** `partial`: the company part of this answer is not current, so companies may be missing. */
  | { readonly kind: 'results'; readonly results: readonly EntitySearchHit[]; readonly stale: boolean; readonly partial: boolean; readonly secondTry?: SecondTry }
  /**
   * A current answer with nothing to show and no next page: the only "no results". `term`: the words searched.
   * `lawsFollow`: the laws' own search found acts, shown under it (never under the *Legislație* chip, where the acts
   * are the result).
   */
  | { readonly kind: 'empty'; readonly term: string; readonly lawsFollow?: true }
  /**
   * Nothing to show, and no claim either (shared-search contract r2 §3, r4):
   * the company part is not current, or the server has more candidates than
   * this field asks for.
   */
  | { readonly kind: 'incomplete'; readonly term: string; readonly reason: 'not-current' | 'more' }
  | { readonly kind: 'error' }
  | { readonly kind: 'invalid' }

export { MIN_QUERY_CHARS }
export const SEARCH_DEBOUNCE_MS = 250
export const SEARCH_LIMIT = 8

// Use existing internal destination mappings. Parliament person/case keys and
// source-only publication links need separate routing work before inclusion.
export const LANDING_SEARCH_TYPES = [
  'organization', 'company', 'public_enterprise', 'ngo', 'organization_unclassified', 'legal_act', 'ins_dataset',
] as const

/**
 * A result no page of the site holds, shown as what it is rather than hidden:
 * an organisation outside the NGO registry that an old classification called
 * one. It has no link; the row says so.
 */
export function isProfileless(hit: Pick<EntitySearchHit, 'docType' | 'href'>): boolean {
  return hit.docType === 'organization_unclassified' && hit.href === ''
}

const NO_TAGS: readonly string[] = []
const NO_ROLES: readonly string[] = []
const NO_RESULTS: readonly EntitySearchHit[] = []
const NO_FILTERS: readonly SearchFilter[] = []

/** How long an answer is trusted from the cache; a non-current one is asked again at once. */
const CURRENT_STALE_MS = 1000 * 60 * 5
const UAT_DIRECTORY_WAIT_MS = 2000

/**
 * One request's answer, as the field reads it. The field asks for the first
 * page only and pages nowhere, so `complete` is whether this page is the whole
 * answer: a current company part and no next page. Hits are the server's own
 * objects, company part and attribution included.
 */
type LandingAnswer = {
  readonly hits: readonly EntitySearchHit[]
  readonly current: boolean
  readonly complete: boolean
  readonly canRankUats: boolean
  readonly secondTry?: SecondTry
}

export function useSearchResults({
  debounceMs = SEARCH_DEBOUNCE_MS,
  docTypes = LANDING_SEARCH_TYPES,
  entityTags = NO_TAGS,
  roles = NO_ROLES,
  isUat = false,
  suggestions: suggestionsEnabled = true,
  uatsFirst = suggestionsEnabled,
  initialTerm = '',
  enabled = true,
}: {
  readonly debounceMs?: number
  /**
   * The families the request asks for. The landing sends its whole set; a
   * page that is about one kind of thing (the companies hub) sends that kind
   * alone, and the narrowing then happens on the server, over the whole
   * index, rather than on the first page as a chip does.
   */
  readonly docTypes?: readonly string[]
  /**
   * Source tags every row must carry (`source::rnong`: the NGO registry's
   * organisations), for a page whose population is a source rather than a
   * kind. Sent with the chips' tags, never instead of them.
   */
  readonly entityTags?: readonly string[]
  /**
   * Roles a row must play, for a page whose population is a role rather than a
   * kind (the public-enterprise hub: an enterprise that is also an institution
   * is indexed as the institution). The server matches any one of them. They
   * replace a chip's roles rather than join them: one more role in that list
   * could only widen the page's population.
   */
  readonly roles?: readonly string[]
  /**
   * Only the places (the city halls of the UATs), for a page about places: the elections front door. Sent
   * to the server as the *Primării* chip sends it, so it narrows over the whole index.
   */
  readonly isUat?: boolean
  /**
   * Whether category words in the text may become chips. Off when the scope
   * is fixed by the caller: a *Primării* chip over company-only rows can only
   * narrow them to nothing.
   */
  readonly suggestions?: boolean
  /**
   * Whether a place's city hall comes first when the text names a UAT, as on
   * the landing. On wherever chips are; a page with a fixed scope that holds
   * the city halls among other kinds asks for it (the procurement front door).
   */
  readonly uatsFirst?: boolean
  /** The text the field starts with: what was typed into the plain field before this one. */
  readonly initialTerm?: string
  /** Off, nothing is asked or kept: a field whose results could not be offered (D6: a direct purchase's supplier by name). */
  readonly enabled?: boolean
} = {}) {
  const [term, setTerm] = useState(initialTerm)
  const [filters, setFilters] = useState<readonly SearchFilter[]>([])
  const { i18n } = useLingui()
  // The tag chips' vocabulary, only where chips are offered: until it is in, the text offers the
  // families' chips alone. The key is the filter labels' (`useEntityTagVocabulary`), so one load serves both.
  const { data: vocabulary } = useQuery({
    queryKey: ['entity-tag-vocabulary'],
    queryFn: loadEntityTagVocabulary,
    enabled: suggestionsEnabled,
    staleTime: Infinity,
  })
  const tagFilters = useMemo(() => (vocabulary ? tagSearchFilters(vocabulary, i18n.locale) : NO_FILTERS), [vocabulary, i18n.locale])
  const serverFilters = searchFilterInput(filters)
  const trimmed = term.trim()
  const normalized = useDebouncedValue(trimmed, debounceMs)
  const isQueryable = normalized.length >= MIN_QUERY_CHARS
  const uatQuery = uatsFirst && filters.length === 0 && entityTags.length === 0
    && roles.length === 0 && docTypes.length > 1 && docTypes.includes('organization')
    ? uatLookupQuery(normalized)
    : null
  // The request carries the query, the caller's scope and the chips' filters.
  // The scope is in the key because the same term over different families is
  // a different answer, and two fields on two pages must not share one. A
  // chip's own `docTypes` wins over the caller's: a chip narrows within the
  // families the field started with, and a field with a fixed scope offers no
  // chips at all.
  const scopeKey = [
    docTypes.join(','),
    ...(entityTags.length > 0 ? [entityTags.join(',')] : []),
    ...(roles.length > 0 ? [`roles:${roles.join(',')}`] : []),
    // Not a tag: `isUat` is its own filter, so it never shares a key with a field whose tag is `uat`.
    ...(isUat ? ['is-uat:true'] : []),
  ].join('|')
  const { data, error, isError, isFetching, isPlaceholderData, isSuccess, refetch } = useQuery({
    queryKey: ['landingUniversalSearch', scopeKey, normalized, serverFilters],
    queryFn: async ({ signal }): Promise<LandingAnswer> => {
      const tags = [...entityTags, ...(serverFilters.entityTags ?? [])]
      const fiscalCode = roles.includes('public_enterprise') ? /^RO[ -]?(\d{1,13})$/i.exec(normalized) : null
      const response = await searchEntitiesLive({
        q: fiscalCode?.[1] ?? normalized, docTypes, ...serverFilters, ...(tags.length > 0 && { entityTags: tags }), ...(isUat && { isUat: true }),
        ...(roles.length > 0 && { roles }), limit: SEARCH_LIMIT,
      }, signal)
      // The engine could not look: an error to retry, never an empty answer.
      if (response.degraded) throw new Error('Search unavailable')
      const current = response.companyContribution === 'CURRENT'
      const hits = response.hits.filter((hit) => (hit.href.startsWith('/') && !hit.isExternal) || isProfileless(hit))
      return {
        hits,
        current,
        // The initial page is the whole answer only when it is current and the
        // server offers no next page; otherwise its emptiness proves nothing.
        complete: current && response.continuation.nextOffset === null,
        canRankUats: response.generation !== null,
        secondTry: response.searchedFor ? { typed: response.query, searched: response.searchedFor } : undefined,
      }
    },
    enabled: isQueryable && enabled,
    retry: false,
    // A non-current answer is not kept as the answer to come back to.
    staleTime: (query) => (query.state.data?.current === false ? 0 : CURRENT_STALE_MS),
    gcTime: 1000 * 60 * 30,
  })
  const uatLookupEnabled = enabled && isQueryable && uatQuery !== null
  const { data: uats, isFetching: uatsFetching } = useQuery({
    queryKey: ['landingUatDirectory'],
    queryFn: loadUatSearchDirectory,
    enabled: uatLookupEnabled,
    retry: false,
    staleTime: Infinity,
    gcTime: Infinity,
  })
  const [directorySlow, setDirectorySlow] = useState(false)
  useEffect(() => {
    if (!uatLookupEnabled || !uatsFetching || uats !== undefined) return
    // Let ordinary results settle even if the optional chunk stalls. A late
    // directory remains usable for the current and subsequent searches.
    const timer = setTimeout(() => setDirectorySlow(true), UAT_DIRECTORY_WAIT_MS)
    return () => clearTimeout(timer)
  }, [uatLookupEnabled, uatsFetching, uats])
  const isRankingUats = uatLookupEnabled && uatsFetching && uats === undefined && !directorySlow
  const results = useMemo(() => {
    const hits = data?.hits ?? NO_RESULTS
    if (uatQuery === null || !data?.canRankUats || !uats) return hits
    return rankUatSearchHits(uatQuery, hits, uats, SEARCH_LIMIT)
  }, [data, uatQuery, uats])
  // The laws' own search, asked beside this one where the field searches every kind and nothing narrows it, or only
  // the *Legislație* chip does (owner, 25 December 2026). Its acts are a group of their own under the field's rows,
  // never mixed into their order. Optional: failed or late (`searchLawsLive` gives up), the field shows its own rows
  // and says nothing of it.
  const lawsOnly = filters.length === 1 && filters[0].id === 'legal_act'
  const lawText = lawsOnly ? normalized : lawSearchText(normalized)
  const lawsWanted = enabled && isQueryable && lawText !== '' && (filters.length === 0 || lawsOnly) && entityTags.length === 0
    && roles.length === 0 && !isUat && docTypes.length > 1 && docTypes.includes('legal_act')
  const { data: lawHits, isFetching: lawsFetching } = useQuery({
    queryKey: ['landingSearchLaws', lawText],
    queryFn: ({ signal }) => searchLawsLive(lawText, signal),
    enabled: lawsWanted,
    retry: false,
    staleTime: CURRENT_STALE_MS,
    gcTime: 1000 * 60 * 30,
  })
  const lawsLoading = lawsWanted && lawsFetching
  /** The group's rows: each act once, so none the field's own rows already show. The first five; under the chip, all asked for. */
  const laws = useMemo(() => {
    if (!lawsWanted || !lawHits) return NO_RESULTS
    const shown = new Set(results.map((hit) => hit.href))
    return lawHits.filter((law) => !shown.has(law.href)).slice(0, lawsOnly ? undefined : LAW_ROWS)
  }, [lawsWanted, lawsOnly, lawHits, results])
  const isCurrent = isQueryable && normalized === trimmed && isSuccess && !isPlaceholderData && !isFetching

  const status: SearchStatus = useMemo(() => {
    if (!trimmed) return filters.length > 0 ? { kind: 'scoped' } : { kind: 'idle' }
    if (trimmed.length < MIN_QUERY_CHARS) return { kind: 'short', remaining: MIN_QUERY_CHARS - trimmed.length }
    if (isError && normalized === trimmed) return { kind: isSearchInputError(error) ? 'invalid' : 'error' }
    if (results.length) return { kind: 'results', results, stale: !isCurrent, partial: data?.current === false, secondTry: data?.secondTry }
    if (isCurrent) {
      // With no row of its own, the field waits for the laws before it says that there is no result.
      if (isRankingUats || lawsLoading) return { kind: 'loading' }
      if (data?.complete) return { kind: 'empty', term: data.secondTry?.searched ?? trimmed, ...(laws.length > 0 && !lawsOnly ? { lawsFollow: true as const } : {}) }
      return { kind: 'incomplete', term: trimmed, reason: data?.current ? 'more' : 'not-current' }
    }
    return normalized === trimmed && isFetching ? { kind: 'loading' } : { kind: 'pending' }
  }, [trimmed, normalized, error, isError, isFetching, results, isCurrent, isRankingUats, lawsLoading, laws, lawsOnly, filters, data])

  const suggestions = useMemo(
    () => (suggestionsEnabled ? suggestFilters(term, filters, tagFilters) : []),
    [suggestionsEnabled, term, filters, tagFilters],
  )

  /**
   * Accepting a suggestion: the chip goes on, and the word that earned it
   * comes out of the text. Both in one step, so there is never a render in
   * which `firma` is a chip and a word at once.
   */
  const addFilter = useCallback((filter: SearchFilter) => {
    setFilters((current) => {
      if (current.some(f => f.id === filter.id)) return current
      // Public-enterprise and PNRR are role scopes; the API roles list is OR,
      // so never present their combination as an intersection.
      const kept = current.filter(f => {
        // INS is a catalog scope: tags, UAT and beneficiary roles do not apply.
        // Switching back to any entity filter also leaves the INS scope.
        if (filter.id === 'ins_dataset' || f.id === 'ins_dataset') return false
        if (filter.entityTag) return f.entityTag !== filter.entityTag
        if (f.entityTag) return true
        return filter.id === 'pnrr' ? f.id !== 'public_enterprise'
          : f.id === 'pnrr' && filter.id !== 'public_enterprise'
      })
      return [...kept, filter]
    })
    setTerm((current) => absorbTriggers(current, filter))
  }, [])

  const removeFilter = useCallback((filter: SearchFilter) => {
    setFilters((current) => current.filter((f) => f.id !== filter.id))
  }, [])

  /** The whole field: text and chips together. Escape's second stage and the clear button. */
  const reset = useCallback(() => {
    setTerm('')
    setFilters([])
  }, [])

  const searchedRef = useRef('')
  useEffect(() => {
    // With rows of its own the field counts them at once, as before. With none it waits for the laws: their acts are
    // then the results the reader sees, and the search is no "no result".
    if (!isCurrent || searchedRef.current === normalized || (results.length === 0 && lawsLoading)) return
    searchedRef.current = normalized
    const shown = results.length || laws.length
    Analytics.capture(Analytics.EVENTS.EntitySearchPerformed, {
      query_len: normalized.length,
      results_count: shown,
      has_results: shown > 0,
      filter_count: filters.length,
    })
  }, [isCurrent, lawsLoading, normalized, results, laws, filters])

  /** A failed search asked again, as it stands. */
  const retry = useCallback(() => void refetch(), [refetch])

  return { term, setTerm, filters, suggestions, addFilter, removeFilter, reset, status, results, laws, isCurrent, isRankingUats, retry }
}

// Only routes with an English interface. Keep any view filters and fragment supplied by the result.
const TRANSLATED_PROFILE = /^\/(?:(?:companies|entities|public-enterprises|ngos|legislation\/acts|procurement\/(?:institutions|suppliers))\/\d+|ngos\/registry\/[^/?#]+|ins\/seturi\/[A-Za-z0-9]+)$/u

export function resultLink(href: string, locale: string) {
  const path = href.split(/[?#]/u, 1)[0]
  if (!TRANSLATED_PROFILE.test(path)) return { to: href as '/' }
  const url = new URL(href, 'https://transparenta.eu')
  const search = parseAppSearch(url.search)
  if (locale === 'en' && !url.searchParams.has('lang')) search.lang = 'en'
  return {
    to: url.pathname as '/',
    ...(Object.keys(search).length ? { search } : {}),
    ...(url.hash ? { hash: url.hash.slice(1) } : {}),
  }
}

export function useEntitySelection({
  onSelect,
  locale = 'ro',
}: { readonly onSelect?: (entity: EntitySearchHit) => void; readonly locale?: string } = {}) {
  const navigate = useNavigate()
  return useCallback((entity: EntitySearchHit | undefined, options?: { readonly skipNavigate?: boolean }) => {
    if (!entity?.href || entity.isExternal) return
    // TEL-001 (owner, 11 December 2026): a pick sends its kind of result only, no entity id.
    Analytics.capture(Analytics.EVENTS.EntitySearchSelected, { doc_type: entity.docType })
    if (!options?.skipNavigate) navigate(resultLink(entity.href, locale))
    onSelect?.(entity)
  }, [navigate, onSelect, locale])
}
