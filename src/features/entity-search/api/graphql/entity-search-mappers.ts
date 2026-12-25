/**
 * Maps the raw `searchEntities` GraphQL shapes onto the UI's
 * `EntitySearchHit` / `EntitySearchResult` seam types. Each hit's deep-link
 * (`href` + `isExternal`) is computed here via the pure routing module so the
 * components never have to know the per-doc-type route map.
 *
 * A hit with no usable target (CUI-spine with empty `cuis`, interim with no
 * `url`) gets `href: ''` + `isExternal: false`; the component renders it as a
 * non-clickable row (an empty href is the "not linkable" sentinel).
 */
import { LEGACY_RECORD_PAGES_HIDDEN } from '@/features/procurement/lib/legacy-pages'
import type {
  EntitySearchFacet,
  EntitySearchHit,
  EntitySearchHitCompany,
  EntitySearchResult,
} from '@/schemas/entity-search'
import { entityHref } from '../../lib/entity-search-routing'
import type {
  RawSearchFacet,
  RawSearchHit,
  RawSearchHitCompany,
  SearchEntitiesAnswer,
} from './entity-search-queries'

function toNumberOrNull(value: string | number | null): number | null {
  if (value == null) return null
  const n = typeof value === 'number' ? value : Number(value)
  return Number.isFinite(n) ? n : null
}

function toStringOrNull(value: string | number | null): string | null {
  if (value == null) return null
  return typeof value === 'string' ? value : String(value)
}

function mapSearchHitCompany(raw: RawSearchHitCompany): EntitySearchHitCompany {
  return {
    registryState: raw.registryState,
    name: raw.name,
    nameSource: raw.nameSource,
    legalForm: raw.legalForm,
    countyCode: raw.countyCode,
    countyName: raw.countyName,
    active: raw.active,
    identifiers: raw.identifiers,
  }
}

export function mapSearchHit(raw: RawSearchHit): EntitySearchHit {
  const cuis = raw.cuis ?? []
  const docId = toStringOrNull(raw.docId)
  const link = entityHref({
    docType: raw.docType,
    cuis,
    docId,
    docKey: raw.docKey,
    url: raw.url,
    ngoRegistryNumber: raw.ngoRegistryNumber ?? null,
  })

  return {
    id: raw.id,
    docType: raw.docType,
    title: raw.title,
    subtitle: raw.subtitle,
    snippet: raw.snippet,
    countyName: raw.countyName,
    roles: raw.roles ?? [],
    // Null stays unknown: neither active nor inactive (contract r2 §4).
    isActive: raw.isActive,
    company: raw.company === null ? null : mapSearchHitCompany(raw.company),
    isUat: raw.isUat ?? null,
    entityTags: raw.entityTags ?? [],
    ngoRegistryNumber: raw.ngoRegistryNumber ?? null,
    ngoRegistryStatus: raw.ngoRegistryStatus ?? null,
    identifiers: raw.identifiers ?? cuis,
    docId,
    docKey: raw.docKey,
    url: raw.url,
    score: toNumberOrNull(raw.score),
    // '' is the "no usable target" sentinel — the row renders non-clickable.
    href: link?.href ?? '',
    isExternal: link?.isExternal ?? false,
  }
}

function mapSearchFacet(raw: RawSearchFacet): EntitySearchFacet {
  return { field: raw.field, value: raw.value, count: raw.count }
}

/**
 * Result kinds left out of search while their pages are hidden (PROC-001, owner 29 November 2026: the contract and
 * procedure pages read legacy procurement only, which the API retired). Their hits and their kind's facet are dropped;
 * the paging stays the server's (`continuation`), so a page may show fewer rows.
 */
export const HIDDEN_DOC_TYPES: ReadonlySet<string> = LEGACY_RECORD_PAGES_HIDDEN ? new Set(['procurement_contract', 'procurement_procedure']) : new Set()

export function mapSearchResult(
  result: SearchEntitiesAnswer,
): EntitySearchResult {
  return {
    query: result.query,
    searchedFor: result.searchedFor ?? null,
    engine: result.engine,
    degraded: result.degraded,
    estimatedTotalHits: result.estimatedTotalHits,
    facets: result.facets.filter((facet) => !(facet.field === 'doc_type' && HIDDEN_DOC_TYPES.has(facet.value))).map(mapSearchFacet),
    hits: result.hits.filter((hit) => !HIDDEN_DOC_TYPES.has(hit.docType)).map(mapSearchHit),
    generation: result.generation,
    companyScope: result.companyScope,
    companyContribution: result.companyContribution,
    companyContributionReason: result.companyContributionReason,
    continuation: result.continuation,
  }
}
