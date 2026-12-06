/**
 * What the entity page reads about what is connected to the institution: the
 * public enterprises it controls (the authority portfolio, the same CUI) and
 * its PNRR projects as a beneficiary (the live PNRR reads). Client reads after
 * the page; nothing holds the server render. Promoted from the approved
 * prototype (`development/prototypes/entities/entity-views`).
 *
 * Spec: docs/superpowers/specs/2026-12-03-entity-views-design.md.
 */
import { useQuery } from '@tanstack/react-query'

import { useProcurementBuyer } from '@/features/procurement/hooks/use-procurement-buyer'
import { hasAnyRecord, isEmptyYear, type BuyerProfile } from '@/features/procurement/lib/buyer-model'
import { fetchAuthorityPortfolio } from '@/features/public-enterprises/api/authority-portfolio-api'
import { hasPortfolio } from '@/features/public-enterprises/lib/authority-portfolio-links'
import { downLanes, portfolioFigures, portfolioRows, type DownLanes, type PortfolioFigures, type PortfolioRow } from '@/features/public-enterprises/lib/authority-portfolio-model'
import { usePnrrLiveOrganizationProfile, usePnrrLiveProjectFacets, usePnrrLiveProjects, usePnrrLiveStatus } from '@/features/pnrr/hooks/use-pnrr-live-data'
import { PNRR_RELEASE_LANES, type PnrrLiveProject } from '@/schemas/pnrr-live'
import type { AuthorityPortfolio } from '@/schemas/public-enterprise-portfolio'

// ──────────────────────────────────────────────────── a read's state ──

/** Every part reads one of four ways: still reading, nothing there (the part goes), not read (said, never a zero), or read. */
export type ReadState<T> =
  { readonly kind: 'loading' } | { readonly kind: 'none' } | { readonly kind: 'error'; readonly retry: () => void } | { readonly kind: 'ready'; readonly data: T }

// ──────────────────────────────────────────────────────── procurement ──

type ProfileRead = { readonly isPending: boolean; readonly isError: boolean; readonly data: BuyerProfile | undefined; readonly refetch: () => unknown }

/**
 * The procurement card's state from the buyer profile read: no card for a buyer with no purchase in SEAP, or none in
 * the page's year (the procurement view says that one; the main view's card has nothing to show for it).
 */
export function procurementState(query: ProfileRead): ReadState<BuyerProfile> {
  if (query.isError) return { kind: 'error', retry: () => void query.refetch() }
  if (query.isPending || query.data === undefined) return { kind: 'loading' }
  const profile = query.data
  if (!hasAnyRecord(profile) || isEmptyYear(profile)) return { kind: 'none' }
  return { kind: 'ready', data: profile }
}

/**
 * The institution as a buyer in the page's year: the procurement view's own read (same query), so the card warms the
 * view and the view's read serves the card. In the browser only, when the card's gate opens on scroll.
 */
export function useEntityProcurement(cui: string, year: number): ReadState<BuyerProfile> {
  return procurementState(useProcurementBuyer(cui, year))
}

// ─────────────────────────────────────────────────────── enterprises ──

export type EnterprisesModel = {
  readonly portfolio: AuthorityPortfolio
  readonly rows: readonly PortfolioRow[]
  readonly down: DownLanes
  readonly figures: PortfolioFigures
}

/**
 * The authority's portfolio, read as the authority page's client read does: the authority's CUI is the entity's.
 * `hasPortfolio` is synchronous, so an institution with none never reads, and its parts never appear.
 */
export function useEntityEnterprises(cui: string): ReadState<EnterprisesModel> {
  const has = hasPortfolio(cui)
  const query = useQuery({
    queryKey: ['entities', cui, 'connected', 'portfolio'],
    queryFn: ({ signal }) => fetchAuthorityPortfolio(cui, { signal }),
    enabled: has,
    staleTime: 5 * 60_000,
  })
  if (!has) return { kind: 'none' }
  if (query.isError) return { kind: 'error', retry: () => void query.refetch() }
  if (query.isPending) return { kind: 'loading' }
  const portfolio = query.data
  if (portfolio === null || portfolio.enterprises.length === 0) return { kind: 'none' }
  const rows = portfolioRows(portfolio)
  return { kind: 'ready', data: { portfolio, rows, down: downLanes(portfolio), figures: portfolioFigures(rows) } }
}

// ─────────────────────────────────────────────────────────────── PNRR ──

export type PnrrStatusCount = { readonly value: string; readonly count: number }

/** A sum over one beneficiary's own projects: its value, how many rows carried one, and whether every project was read. */
export type PnrrSum = { readonly value: string; readonly covered: number; readonly complete: boolean }

export type PnrrModel = {
  /** The facets' count: the release's own number of projects for this beneficiary. */
  readonly projectCount: number
  readonly statuses: readonly PnrrStatusCount[]
  /** The MIPE project lane's date (as `PnrrReleaseSourceDates` reads it), else the release's snapshot date. */
  readonly asOf: string | null
  /** The rows read (the first page, up to 100: an anonymous visitor's limit). */
  readonly projects: ReadState<{ readonly rows: readonly PnrrLiveProject[]; readonly complete: boolean }>
  /** The projects' reported value, summed over this beneficiary's rows; null while the rows are not read. */
  readonly value: PnrrSum | null
  /** Payments: served by the organisation profile only; `withheld` when this release does not publish them. */
  readonly paid:
    { readonly kind: 'withheld' } | { readonly kind: 'loading' } | { readonly kind: 'error' } | { readonly kind: 'ready'; readonly lei: string | null; readonly count: number }
  /** Mean physical and financial progress over the rows that report one. */
  readonly physical: { readonly mean: number; readonly covered: number } | null
  readonly financial: { readonly mean: number; readonly covered: number } | null
}

const PROJECTS_FIRST_PAGE = 100

const mean = (values: readonly number[]) => (values.length === 0 ? null : values.reduce((sum, value) => sum + value, 0) / values.length)

/** Exact decimal text, summed in whole bani so the float noise in the source text („5726071.119999999") never shows. */
export function sumDecimals(values: readonly string[]): string {
  const bani = values.reduce((sum, value) => sum + Math.round(Number(value) * 100), 0)
  return (bani / 100).toFixed(2)
}

function progressOf(rows: readonly PnrrLiveProject[], pick: (row: PnrrLiveProject) => number | null) {
  const values = rows.flatMap((row) => {
    const value = pick(row)
    return value === null ? [] : [value]
  })
  const average = mean(values)
  return average === null ? null : { mean: average, covered: values.length }
}

/**
 * One beneficiary's PNRR, from the live reads, gated on the release as the PNRR pages are. This release withholds
 * the organisation profile (`organizations` abstained), so the totals come from the beneficiary's own projects; the
 * profile is read only where a release serves it, and gives the payments.
 */
export function useEntityPnrr(cui: string): ReadState<PnrrModel> {
  const status = usePnrrLiveStatus()
  const release = status.data?.pnrrCurrentRelease
  const organizationsServed = status.data ? !status.data.pnrrCapabilities.some(({ id, state }) => id === 'organizations' && state === 'abstained') : false
  const filters = { beneficiaryCui: cui }
  const facets = usePnrrLiveProjectFacets(filters)
  // The list only for a beneficiary the facets name: most institutions have no projects.
  const projects = usePnrrLiveProjects({ filters, first: PROJECTS_FIRST_PAGE, enabled: (facets.data?.totalCount ?? 0) > 0 })
  const profile = usePnrrLiveOrganizationProfile(cui, organizationsServed)

  if (status.isError) return { kind: 'error', retry: () => void status.refetch() }
  // A release that abstains serves nothing for anyone: not read, never „none" (the card and the menu entry hide either way).
  if (release?.state === 'abstained') return { kind: 'error', retry: () => void status.refetch() }
  if (facets.isError) return { kind: 'error', retry: () => void facets.refetch() }
  if (status.isPending || facets.isPending) return { kind: 'loading' }
  if (facets.data.totalCount === 0) return { kind: 'none' }

  const rows = projects.data?.edges.map(({ node }) => node) ?? []
  const complete = projects.data ? !projects.data.pageInfo.hasNextPage : false
  const valued = rows.flatMap((row) => (row.totalValueRon === null ? [] : [row.totalValueRon]))
  const mipeLane = release?.lanes.find((lane) => lane.lane === PNRR_RELEASE_LANES.mipeProjects)

  return {
    kind: 'ready',
    data: {
      projectCount: facets.data.totalCount,
      statuses: facets.data.statuses.map(({ value, count }) => ({ value, count })),
      asOf: mipeLane?.asOf ?? release?.sourceSnapshotAt ?? null,
      projects: projects.isError ? { kind: 'error', retry: () => void projects.refetch() } : projects.data ? { kind: 'ready', data: { rows, complete } } : { kind: 'loading' },
      value: projects.data && valued.length > 0 ? { value: sumDecimals(valued), covered: valued.length, complete: complete && valued.length === rows.length } : null,
      paid: !organizationsServed
        ? { kind: 'withheld' }
        : profile.isError
          ? { kind: 'error' }
          : profile.data
            ? { kind: 'ready', lei: profile.data.payments.totalLei, count: profile.data.payments.count }
            : { kind: 'loading' },
      physical: projects.data ? progressOf(rows, (row) => row.physicalProgressRatio) : null,
      financial: projects.data ? progressOf(rows, (row) => row.financialProgressRatio) : null,
    },
  }
}

/** The largest projects by reported value; rows without one go last. */
export function largestProjects(rows: readonly PnrrLiveProject[]): readonly PnrrLiveProject[] {
  const value = (row: PnrrLiveProject) => (row.totalValueRon === null ? -Infinity : Number(row.totalValueRon))
  return [...rows].sort((a, b) => value(b) - value(a))
}

// ──────────────────────────────────────────────────────────── status ──

export type PnrrTone = 'done' | 'running' | 'early' | 'unknown'

/** MIPE's own status words, in capitals at the source. */
export function pnrrTone(value: string | null): PnrrTone {
  const word = value?.toLocaleUpperCase('ro-RO') ?? ''
  if (word.startsWith('FINALIZAT')) return 'done'
  if (word.includes('SUB 30')) return 'early'
  if (word.startsWith('ÎN IMPLEMENTARE') || word.startsWith('IN IMPLEMENTARE')) return 'running'
  return 'unknown'
}

/** „ÎN IMPLEMENTARE (sub 30%)" → „În implementare (sub 30%)": MIPE's word, in the page's casing. */
export function pnrrStatusLabel(value: string | null): string | null {
  const word = value?.trim()
  if (!word) return null
  const lower = word.toLocaleLowerCase('ro-RO')
  return lower.charAt(0).toLocaleUpperCase('ro-RO') + lower.slice(1)
}

const TONE_ORDER: readonly PnrrTone[] = ['done', 'running', 'early', 'unknown']

export function orderStatuses(statuses: readonly PnrrStatusCount[]): readonly PnrrStatusCount[] {
  return [...statuses].sort((a, b) => TONE_ORDER.indexOf(pnrrTone(a.value)) - TONE_ORDER.indexOf(pnrrTone(b.value)) || b.count - a.count)
}
