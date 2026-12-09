import { useEffect, useRef } from 'react'
import { Link } from '@tanstack/react-router'
import { plural, t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { SignInToSeeMore } from '@/components/auth/sign-in-to-see-more'
import type { PagingGateState } from '@/components/auth/use-paging-gate'
import { HubInfoNote } from '@/features/statistics/components/hub/hub-info-note'
import { isAuthRequired } from '@/lib/api/auth-required'
import { getPaginationRange } from '@/lib/pagination-range'
import { cn } from '@/lib/utils'
import type { MembersDirectory } from '../hooks/use-parliament-members-list'
import { parliamentSiteKeys } from '../lib/parliament-list-address'
import { PARLIAMENT_ROWS_CLASS } from '../lib/parliament-main-theme'
import { CLEAR_MEMBERS_FILTERS, countyLabel, GROUP_SWATCH_CLASS, isMembersListFiltered, isUnaffiliatedGroupId, MEMBERS_LIST_PAGE_SIZE, type MembersListRow, type MembersListState } from '../lib/members-list-state'
import { MembersListLink } from './parliament-members-list-controls'
import { PARLIAMENT_UNDER_BAR_SCROLL_MARGIN_CLASS } from './parliament-list-kit'

/**
 * The list of deputies and senators: how many mandates the filters leave, the rows, the pages. Loading, an empty
 * answer and a failed read are three different things here: a failed read never says "there are none".
 */

const QUIET_BUTTON = 'inline-flex min-h-11 items-center text-sm font-medium text-foreground underline-offset-4 hover:underline pointer-fine:min-h-0'

/** A seat that has ended: a hollow mark and the plain words, never a tinted pill. */
export function EndedMandateMark({ className }: { readonly className?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-1.5 whitespace-nowrap text-xs font-normal text-muted-foreground', className)}>
      <span aria-hidden="true" className="size-2 rounded-full border border-muted-foreground" />
      {t`Mandat încheiat`}
    </span>
  )
}

const NAME_SPAN: Readonly<Record<string, string>> = { '11': 'sm:col-span-5', '10': 'sm:col-span-7', '01': 'sm:col-span-8', '00': 'sm:col-span-10' }

/**
 * One deputy or senator. The whole row opens the member's page; from `sm` the group is its own link, to the group's
 * page (not for the unaffiliated, who are no group). A column the filter already fixes (the chamber, a single group) is left out: the fact is said once.
 */
function MemberRow({ row, showGroup, showChamber }: { readonly row: MembersListRow; readonly showGroup: boolean; readonly showChamber: boolean }) {
  const county = row.constituencyName ? countyLabel(row.constituencyName) : null
  const unaffiliated = isUnaffiliatedGroupId(row.groupId)
  return (
    <li data-members-row="" className="relative grid grid-cols-1 gap-x-4 px-1 py-2.5 transition-colors hover:bg-muted/40 sm:grid-cols-12 sm:items-center">
      <span className={cn('min-w-0', NAME_SPAN[`${showGroup ? '1' : '0'}${showChamber ? '1' : '0'}`])}>
        <Link
          to="/parlament/membri/$memberId"
          params={{ memberId: row.memberId }}
          search={parliamentSiteKeys as never}
          className="text-sm font-medium text-foreground underline-offset-4 after:absolute after:inset-0 hover:underline"
        >
          {row.fullName}
        </Link>
        {row.isCurrent ? null : <EndedMandateMark className="ml-2 align-middle" />}
      </span>
      <span className="mt-0.5 flex min-w-0 flex-wrap items-center gap-x-1.5 text-xs text-muted-foreground sm:contents sm:text-sm">
        {showGroup ? (
          <span className="flex min-w-0 items-center gap-2 sm:col-span-3">
            {row.groupName ? (
              <>
                <span aria-hidden="true" className={GROUP_SWATCH_CLASS} style={{ backgroundColor: row.color }} />
                {/* On a phone the row is one target; from `sm` the group is a link of its own. The unaffiliated are no group
                    (owner: not a party), so their cell is never a link. */}
                <span className={unaffiliated ? 'min-w-0 truncate' : 'sm:hidden'} data-unaffiliated-cell={unaffiliated ? '' : undefined}>
                  {row.groupName}
                </span>
                {unaffiliated ? null : (
                <Link
                  to="/parlament/grupuri/$groupId"
                  params={{ groupId: row.groupId }}
                  search={parliamentSiteKeys as never}
                  className="relative hidden min-w-0 truncate underline-offset-4 hover:text-foreground hover:underline sm:inline"
                >
                  {row.groupName}
                </Link>
                )}
              </>
            ) : (
              <span className="max-sm:hidden">—</span>
            )}
          </span>
        ) : null}
        {showGroup && row.groupName && county ? (
          <span aria-hidden="true" className="sm:hidden">
            ·
          </span>
        ) : null}
        <span className={cn('min-w-0 truncate sm:col-span-2', !county && 'max-sm:hidden')}>{county ?? '—'}</span>
        {showChamber ? (
          <>
            {(showGroup && row.groupName) || county ? (
              <span aria-hidden="true" className="sm:hidden">
                ·
              </span>
            ) : null}
            <span className="sm:col-span-2 sm:text-right">{row.chamber === 'camera' ? t`deputat` : t`senator`}</span>
          </>
        ) : null}
      </span>
    </li>
  )
}

/** Rows not read yet, as tall as the rows that replace them. */
function RowsPending({ rows }: { readonly rows: number }) {
  return (
    <div aria-busy="true" aria-label={t`Se încarcă lista`} className={PARLIAMENT_ROWS_CLASS}>
      {Array.from({ length: rows }, (_, index) => (
        <div key={index} className="flex h-14 items-center px-1 sm:h-11">
          <div className="h-4 w-48 max-w-full animate-pulse rounded-sm bg-muted/60" />
        </div>
      ))}
    </div>
  )
}

const PAGE_LINK =
  'inline-flex h-11 min-w-11 items-center justify-center gap-1 rounded-sm border border-foreground/25 px-3 text-sm tabular-nums transition-colors hover:border-foreground/60 pointer-fine:h-9'
const PAGE_OFF = 'pointer-events-none border-border text-muted-foreground/60'

/**
 * The pages. A reader who is not signed in reads the first page: the sign-in control stands where the pages would
 * be. Until the browser knows the reader, nothing leads past the first page.
 */
function Pager({ page, totalPages, gate }: { readonly page: number; readonly totalPages: number; readonly gate: PagingGateState }) {
  if (totalPages <= 1) return null
  const held = gate === 'pending'
  return (
    <nav aria-label={t`Paginile listei`} className="mt-4 flex flex-wrap items-center justify-between gap-3">
      <p className="text-sm tabular-nums text-muted-foreground">{t`Pagina ${page} din ${totalPages}`}</p>
      {gate === 'sign-in' || gate === 'renew' ? (
        <SignInToSeeMore state={gate} />
      ) : (
        <div className="flex items-center gap-1">
          {page > 1 ? (
            <MembersListLink patch={{ page: page - 1 }} replace={false} label={t`Pagina anterioară`} className={PAGE_LINK}>
              <ChevronLeft aria-hidden="true" className="size-4" />
            </MembersListLink>
          ) : (
            <span aria-hidden="true" className={cn(PAGE_LINK, PAGE_OFF)}>
              <ChevronLeft className="size-4" />
            </span>
          )}
          <span className="hidden items-center gap-1 sm:flex">
            {getPaginationRange(page, totalPages).map((item, index) =>
              item === 'ellipsis' ? (
                <span key={`gap-${String(index)}`} aria-hidden="true" className="px-1 text-sm text-muted-foreground">
                  …
                </span>
              ) : held && item > 1 ? (
                <span key={item} aria-hidden="true" className={cn(PAGE_LINK, PAGE_OFF)}>
                  {item}
                </span>
              ) : (
                <MembersListLink
                  key={item}
                  patch={{ page: item }}
                  replace={false}
                  current={item === page ? 'page' : undefined}
                  label={t`Pagina ${item}`}
                  className={cn(PAGE_LINK, item === page && 'border-foreground bg-foreground font-medium text-background')}
                >
                  {item}
                </MembersListLink>
              ),
            )}
          </span>
          {page < totalPages && !held ? (
            <MembersListLink patch={{ page: page + 1 }} replace={false} label={t`Pagina următoare`} className={PAGE_LINK}>
              <ChevronRight aria-hidden="true" className="size-4" />
            </MembersListLink>
          ) : (
            <span aria-hidden="true" className={cn(PAGE_LINK, PAGE_OFF)}>
              <ChevronRight className="size-4" />
            </span>
          )}
        </div>
      )}
    </nav>
  )
}

/** The way back from a page past the end: the last page (the first page's address when there is only one). */
function PastEndLink({ lastPage }: { readonly lastPage: number }) {
  return (
    <MembersListLink patch={{ page: lastPage > 1 ? lastPage : undefined }} replace={false} className={cn(QUIET_BUTTON, 'mt-1')}>
      {t`Mergi la ultima pagină (${lastPage})`}
    </MembersListLink>
  )
}

/** A failed read of the list, in today's words, with the retry. */
function ListLoadError({ onRetry, className }: { readonly onRetry: () => void; readonly className?: string }) {
  return (
    <div role="alert" className={cn('space-y-3 border-y border-border/70 py-4 text-sm text-muted-foreground', className)}>
      <p>
        <span className="font-medium text-foreground">{t`Lista parlamentarilor nu a putut fi încărcată.`}</span>{' '}
        {t`Serviciul de date nu a răspuns. Reîncearcă înainte de a concluziona că nu există membri pentru filtrele alese.`}
      </p>
      <button
        type="button"
        onClick={onRetry}
        className="inline-flex min-h-11 items-center rounded-sm border px-3 text-sm font-medium text-foreground transition-colors hover:bg-muted pointer-fine:min-h-9"
      >
        {t`Reîncearcă`}
      </button>
    </div>
  )
}

/** What the count counts, said once, behind the info mark: mandates, not seats. */
function MandatesNote({ seats }: { readonly seats: { readonly camera: number; readonly senat: number } | undefined }) {
  return (
    <HubInfoNote label={t`Despre această listă`}>
      <p>
        <Trans>
          Lista cuprinde mandate, nu locuri: un parlamentar care a fost înlocuit rămâne în listă, cu mențiunea „Mandat încheiat”, iar voturile lui rămân ale lui. De aceea lista are
          mai multe rânduri decât locuri.
        </Trans>
      </p>
      {seats ? <p>{t`Locuri ocupate azi: ${seats.camera} în Camera Deputaților și ${seats.senat} în Senat.`}</p> : null}
      <p>
        <Trans>Numele sunt scrise cum le publică cele două camere, cu numele de familie întâi.</Trans>
      </p>
    </HubInfoNote>
  )
}

function countText(total: number, estimated: boolean, filtered: boolean): string {
  if (estimated) return plural(total, { one: 'peste # mandat', few: 'peste # mandate', other: 'peste # de mandate' })
  return filtered
    ? plural(total, { one: '# mandat găsit', few: '# mandate găsite', other: '# de mandate găsite' })
    : plural(total, { one: '# mandat, în ordine alfabetică', few: '# mandate, în ordine alfabetică', other: '# de mandate, în ordine alfabetică' })
}

export function MembersDirectoryList({
  state,
  directory,
  seats,
}: {
  readonly state: MembersListState
  readonly directory: MembersDirectory
  /** Seats held today per chamber, for the note. */
  readonly seats: { readonly camera: number; readonly senat: number } | undefined
}) {
  const { shown, stale, isLoading, isError, error, refetch, gate } = directory
  const top = useRef<HTMLDivElement>(null)
  const page = state.page
  const firstPage = useRef(page)
  useEffect(() => {
    if (firstPage.current === page) return
    firstPage.current = page
    // A new page starts at its first row, under the section bar.
    top.current?.scrollIntoView({ block: 'start' })
  }, [page])
  const filtered = isMembersListFiltered(state)
  const refused = isError && isAuthRequired(error)
  return (
    <div ref={top} className={PARLIAMENT_UNDER_BAR_SCROLL_MARGIN_CLASS}>
      <div className="flex min-h-11 flex-wrap items-center justify-between gap-x-4 pointer-fine:min-h-9">
        <p className={cn('text-sm text-muted-foreground transition-opacity', stale && 'opacity-50')} aria-live="polite" aria-busy={stale}>
          {shown ? (
            shown.total > 0 ? (
              <>
                <span className="tabular-nums" data-members-count={shown.total}>
                  {countText(shown.total, shown.totalEstimated, filtered)}
                </span>{' '}
                <MandatesNote seats={seats} />
              </>
            ) : null
          ) : isLoading ? (
            t`Se încarcă lista…`
          ) : null}
        </p>
        {filtered ? (
          <MembersListLink patch={CLEAR_MEMBERS_FILTERS} className={QUIET_BUTTON}>
            {t`Șterge filtrele`}
          </MembersListLink>
        ) : null}
      </div>
      {shown ? (
        shown.rows.length === 0 && shown.total > 0 ? (
          // A page past the end (`?page=99`): said, with the way back to the last page.
          <div className="border-y border-border/70 py-6 text-sm text-muted-foreground" data-members-past-end>
            <p className="font-medium text-foreground">
              {t`Pagina ${page} nu are mandate.`}{' '}
              {plural(shown.totalPages, { one: 'Lista are # pagină.', few: 'Lista are # pagini.', other: 'Lista are # de pagini.' })}
            </p>
            <PastEndLink lastPage={shown.totalPages} />
          </div>
        ) : shown.total === 0 ? (
          <div className="border-y border-border/70 py-6 text-sm text-muted-foreground">
            <p className="font-medium text-foreground">{t`Niciun mandat nu corespunde filtrelor alese.`}</p>
            <p className="mt-1">{t`Modifică filtrele sau caută alt nume.`}</p>
          </div>
        ) : (
          <>
            <ul className={cn(PARLIAMENT_ROWS_CLASS, 'transition-opacity', stale && 'opacity-50')}>
              {shown.rows.map((row) => (
                <MemberRow key={row.memberId} row={row} showGroup={state.grup.length !== 1} showChamber={state.chamber === undefined} />
              ))}
            </ul>
            {refused ? <SignInToSeeMore state={gate === 'renew' ? 'renew' : 'sign-in'} className="mt-4" /> : <Pager page={shown.page} totalPages={shown.totalPages} gate={gate} />}
          </>
        )
      ) : refused ? (
        // A later page the API refused: no retry brings it, signing in does.
        <SignInToSeeMore state={gate === 'renew' ? 'renew' : 'sign-in'} className="mt-2" />
      ) : isError ? (
        <ListLoadError onRetry={() => void refetch()} />
      ) : (
        <RowsPending rows={MEMBERS_LIST_PAGE_SIZE} />
      )}
      {shown && isError && !refused ? <ListLoadError onRetry={() => void refetch()} className="mt-4" /> : null}
    </div>
  )
}
