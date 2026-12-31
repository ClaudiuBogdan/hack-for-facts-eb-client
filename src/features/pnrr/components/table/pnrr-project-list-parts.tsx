import { useEffect } from 'react'
import { Plural, Trans } from '@lingui/react/macro'
import { t } from '@lingui/core/macro'
import { AlertTriangle, ChevronLeft, ChevronRight } from 'lucide-react'
import { SignInToSeeMore } from '@/components/auth/sign-in-to-see-more'
import type { PagingGateState } from '@/components/auth/use-paging-gate'
import type { usePnrrFilterState } from '../../hooks/usePnrrFilterState'
import { usePnrrProjectDetail } from '../../hooks/usePnrrData'
import { hasPnrrComponentMeasureConflict } from '../../lib/data-transform'
import { PNRR_TITLE_FLAG_SERVED } from '../../lib/title-flag'
import type { PnrrWorkerProjectPage } from '../../workers/pnrr-worker-types'
import { PnrrProjectDrawer } from './PnrrProjectDrawer'

type FilterState = ReturnType<typeof usePnrrFilterState>

/** The panel of the project named in the address, or why it cannot be shown. */
export function PnrrSelectedProject({ filterState }: { readonly filterState: FilterState }) {
  const selectedProjectId = filterState.search.panel === 'project' ? filterState.search.panelProjectId : null
  const { data: selectedProjectResult, isLoading: isProjectDetailLoading, isError: isProjectDetailError } = usePnrrProjectDetail(selectedProjectId)
  const selectedProject = selectedProjectResult?.project ?? null

  return (
    <>
      {selectedProjectId && isProjectDetailLoading && (
        <div className="border-2 border-[var(--pnrr-border)] bg-[var(--pnrr-card)] px-4 py-3 text-sm font-bold text-[var(--pnrr-muted)]" role="status">
          <Trans>Loading the complete MIPE project record…</Trans>
        </div>
      )}
      {selectedProjectId && !isProjectDetailLoading && (isProjectDetailError || !selectedProject) && (
        <div
          className="flex flex-wrap items-center justify-between gap-3 border-2 border-[var(--pnrr-orange)] bg-[var(--pnrr-card)] px-4 py-3 text-sm text-[var(--pnrr-fg)]"
          role="alert"
        >
          <span>
            <Trans>This project link is stale or the project is unavailable in the loaded MIPE snapshot.</Trans>
          </span>
          <button type="button" onClick={filterState.closePanel} className="border-2 border-[var(--pnrr-border)] px-3 py-1 font-black uppercase">
            <Trans>Close details</Trans>
          </button>
        </div>
      )}
      <PnrrProjectDrawer project={selectedProject} onClose={filterState.closePanel} />
    </>
  )
}

/** A list of projects with no row: which filters contradict each other, or how to go on. */
export function PnrrNoProjects({ filterState }: { readonly filterState: FilterState }) {
  const hasDimensionConflict = hasPnrrComponentMeasureConflict(filterState.search)

  return (
    <div className="border-2 border-[var(--pnrr-border)] bg-[var(--pnrr-card)] p-8" style={{ borderRadius: '6px' }}>
      <div className="flex flex-col items-center justify-center py-16">
        <div className="border-2 border-[var(--pnrr-border)] bg-[var(--pnrr-bg)] p-4">
          <AlertTriangle className="h-8 w-8 text-[var(--pnrr-muted)]" />
        </div>
        <p className="mt-4 text-lg font-black text-[var(--pnrr-fg)]">
          {hasDimensionConflict ? <Trans>Selected component and measure cannot match</Trans> : <Trans>No projects found</Trans>}
        </p>
        <p className="mt-1 text-sm text-[var(--pnrr-muted)]">
          {hasDimensionConflict ? (
            <Trans>The selected measure belongs to another component. Remove one of these filters or choose a measure from the selected component.</Trans>
          ) : (
            <Trans>Try changing the filters or searching for something else.</Trans>
          )}
        </p>
        {PNRR_TITLE_FLAG_SERVED && filterState.search.search && !hasDimensionConflict ? (
          <p className="mt-1 text-sm text-[var(--pnrr-muted)]">
            <Trans>Titles that are not shown cannot be searched.</Trans>
          </p>
        ) : null}
        <button
          onClick={() => filterState.clearFilters()}
          className="mt-4 border-2 border-[var(--pnrr-border)] bg-[var(--pnrr-bg)] px-4 py-2 text-sm font-bold uppercase tracking-wide text-[var(--pnrr-fg)] transition-colors hover:bg-[var(--pnrr-fg)] hover:text-[var(--pnrr-bg)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--pnrr-blue)]"
        >
          <Trans>Clear all filters</Trans>
        </button>
      </div>
    </div>
  )
}

export type PnrrProjectPagerProps = {
  readonly page: Pick<PnrrWorkerProjectPage, 'page' | 'pageSize' | 'totalPages' | 'totalCount'>
  readonly filterState: FilterState
  readonly isPageStatePending?: boolean
  /**
   * The paging rule (owner, 1 December 2026), from the dashboard that reads
   * the pages: `sign-in`/`renew` puts the sign-in control where the page
   * controls were; `pending` holds them until the visitor is known.
   */
  readonly gate?: PagingGateState
  /** The page shown is page 1 although the address asks for a later one: the address is not corrected to it. */
  readonly isPageHeld?: boolean
}

export function PnrrProjectPager({ page, filterState, isPageStatePending = false, gate = 'open', isPageHeld = false }: PnrrProjectPagerProps) {
  const { setPagination } = filterState
  const requestedPage = filterState.search.page ?? 1

  useEffect(() => {
    if (!isPageStatePending && !isPageHeld && requestedPage > page.totalPages && requestedPage !== page.page) {
      setPagination(page.page, page.pageSize)
    }
  }, [isPageStatePending, isPageHeld, page.page, page.pageSize, page.totalPages, requestedPage, setPagination])

  const goToPage = (target: number) => setPagination(target, page.pageSize)
  // Until the visitor is known, nothing moves past the first page.
  const heldByGate = gate === 'pending'
  const signIn = gate === 'sign-in' || gate === 'renew' ? gate : null

  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex items-center gap-2 text-sm text-[var(--pnrr-muted)]">
        <span>
          <Plural value={page.totalCount} one="# project" other="# projects" />
        </span>
        <span>·</span>
        <span>
          {page.page} / {page.totalPages}
        </span>
      </div>
      {signIn ? (
        // Past the first page, for a visitor who is not signed in: the rows shown stay, the pages go.
        <SignInToSeeMore state={signIn} className="justify-center sm:justify-end" />
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-3 sm:justify-end">
          {/* Mobile compact pagination */}
          <div className="flex items-center gap-1 sm:hidden" role="navigation" aria-label={t`Project pages`}>
            <button
              type="button"
              aria-label={t`Previous project page`}
              disabled={page.page <= 1}
              onClick={() => filterState.setPagination(page.page - 1, page.pageSize)}
              className="inline-flex h-8 w-8 items-center justify-center border-2 border-[var(--pnrr-border)] bg-[var(--pnrr-card)] text-[var(--pnrr-fg)] disabled:opacity-40 transition-colors hover:bg-[var(--pnrr-fg)] hover:text-[var(--pnrr-bg)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--pnrr-blue)]"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className="px-2 text-xs tabular-nums text-[var(--pnrr-muted)]">
              {page.page} / {page.totalPages}
            </span>
            <button
              type="button"
              aria-label={t`Next project page`}
              disabled={page.page >= page.totalPages || heldByGate}
              onClick={() => filterState.setPagination(page.page + 1, page.pageSize)}
              className="inline-flex h-8 w-8 items-center justify-center border-2 border-[var(--pnrr-border)] bg-[var(--pnrr-card)] text-[var(--pnrr-fg)] disabled:opacity-40 transition-colors hover:bg-[var(--pnrr-fg)] hover:text-[var(--pnrr-bg)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--pnrr-blue)]"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
          {/* Desktop pagination */}
          <div className="hidden items-center gap-1 sm:flex" role="navigation" aria-label={t`Project pages`}>
            <button
              type="button"
              aria-label={t`Previous project page`}
              disabled={page.page <= 1}
              onClick={() => filterState.setPagination(page.page - 1, page.pageSize)}
              className="inline-flex h-8 items-center gap-1 border-2 border-[var(--pnrr-border)] bg-[var(--pnrr-card)] px-3 text-xs font-bold text-[var(--pnrr-fg)] disabled:opacity-40 transition-colors hover:bg-[var(--pnrr-fg)] hover:text-[var(--pnrr-bg)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--pnrr-blue)]"
            >
              <ChevronLeft className="h-4 w-4" />
              <Trans>Previous</Trans>
            </button>
            <div className="flex items-center gap-1">
              {getPaginationRange(page.page, page.totalPages).map((item, idx) => {
                if (item === 'ellipsis') {
                  return (
                    <span key={`ellipsis-${idx}`} className="shrink-0 px-1.5 text-xs text-[var(--pnrr-muted)]">
                      …
                    </span>
                  )
                }
                const isActive = item === page.page
                return (
                  <button
                    key={item}
                    type="button"
                    aria-label={t`Go to project page ${item}`}
                    aria-current={isActive ? 'page' : undefined}
                    disabled={heldByGate && item > 1}
                    className={`h-8 w-8 shrink-0 border-2 text-xs font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--pnrr-blue)] disabled:opacity-40 ${
                      isActive
                        ? 'border-[var(--pnrr-fg)] bg-[var(--pnrr-fg)] text-[var(--pnrr-bg)]'
                        : 'border-[var(--pnrr-border)] bg-[var(--pnrr-card)] text-[var(--pnrr-fg)] hover:bg-[var(--pnrr-fg)] hover:text-[var(--pnrr-bg)]'
                    }`}
                    onClick={() => goToPage(item)}
                  >
                    {item}
                  </button>
                )
              })}
            </div>
            <button
              type="button"
              aria-label={t`Next project page`}
              disabled={page.page >= page.totalPages || heldByGate}
              onClick={() => filterState.setPagination(page.page + 1, page.pageSize)}
              className="inline-flex h-8 items-center gap-1 border-2 border-[var(--pnrr-border)] bg-[var(--pnrr-card)] px-3 text-xs font-bold text-[var(--pnrr-fg)] disabled:opacity-40 transition-colors hover:bg-[var(--pnrr-fg)] hover:text-[var(--pnrr-bg)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--pnrr-blue)]"
            >
              <Trans>Next</Trans>
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

function getPaginationRange(current: number, total: number): Array<number | 'ellipsis'> {
  if (total <= 7) {
    return Array.from({ length: total }, (_, i) => i + 1)
  }

  const pages: Array<number | 'ellipsis'> = [1]

  if (current <= 4) {
    for (let i = 2; i <= 5; i++) {
      pages.push(i)
    }
    pages.push('ellipsis')
    pages.push(total)
  } else if (current >= total - 3) {
    pages.push('ellipsis')
    for (let i = total - 4; i <= total; i++) {
      pages.push(i)
    }
  } else {
    pages.push('ellipsis')
    for (let i = current - 1; i <= current + 1; i++) {
      pages.push(i)
    }
    pages.push('ellipsis')
    pages.push(total)
  }

  return pages
}
