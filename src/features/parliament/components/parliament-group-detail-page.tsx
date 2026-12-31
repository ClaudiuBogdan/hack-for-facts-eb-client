import { t } from '@lingui/core/macro'
import { Link, useNavigate, useSearch } from '@tanstack/react-router'
import { useMemo, useState } from 'react'
import type { ParliamentMember } from '@/schemas/parliament'
import { cn } from '@/lib/utils'
import { Input } from '@/components/ui/input'
import { ParliamentLoadErrorPage } from './parliament-load-error-page'
import {
  useParliamentGroup,
  useParliamentGroupCohesion,
  useParliamentGroupMembers,
} from '../hooks/use-parliament-data'
import {
  LATEST_LEGISLATURE,
  PARLIAMENT_LEGISLATURE_YEARS,
} from '../api/graphql/parliament-translate'
import { useDebouncedCommit } from '../hooks/use-debounced-commit'
import { formatMemberName, getChamberLabel } from '../lib/formatting'
import { holdsMinoritySeat } from '../lib/member-election'
import { PARLIAMENT_EXACT_PATH_ACTIVE } from '../lib/parliament-bar'
import { parliamentSiteKeys } from '../lib/parliament-list-address'
import {
  buildCountyFacets,
  cohesionWindow,
  isCurrentLegislature,
  matchCohesionRow,
  parseGroupDetailSearch,
  resolveGroupLegislature,
  selectRosterMembers,
} from '../lib/group-roster'
import {
  GROUP_BREADCRUMB_BG,
  GROUP_NOTICE_BG,
  GROUP_SURFACE,
  groupBadgeClassName,
  groupCardClassName,
  groupChamberColor,
  groupControlClassName,
  groupEyebrowClassName,
  groupMutedTextClassName,
  groupNoticeClassName,
  groupPageContainerClassName,
  groupSectionTitleClassName,
  PARLIAMENT_RESOURCE_PURPLE,
} from '../lib/group-theme'
import { ParliamentToTopButton } from './parliament-to-top-button'
import { ParliamentGroupCohesionPanel } from './parliament-group-cohesion-panel'
import { ParliamentGroupDetailSkeleton } from './parliament-group-detail-skeleton'

type Props = {
  readonly groupId: string
}

function StatBlock({
  value,
  label,
}: {
  readonly value: string
  readonly label: string
}) {
  return (
    <div>
      <span className="block text-3xl font-bold tabular-nums">{value}</span>
      <span className="text-sm text-white/90">{label}</span>
    </div>
  )
}

/** The name search of the roster: what is typed stays as typed, the address gets it trimmed. */
function RosterNameField({ value, onCommit }: { readonly value: string | undefined; readonly onCommit: (value: string | undefined) => void }) {
  const { draft, setDraft } = useDebouncedCommit(value, onCommit)
  return (
    <Input
      id="group-roster-search"
      type="search"
      value={draft}
      placeholder={t`ex. Popescu`}
      onChange={(event) => setDraft(event.target.value)}
      className={cn(groupControlClassName, 'mt-1.5 w-full')}
    />
  )
}

function GroupNotice({ children }: { readonly children: React.ReactNode }) {
  return (
    <div
      className={groupNoticeClassName}
      style={{
        backgroundColor: GROUP_NOTICE_BG,
        borderLeftColor: PARLIAMENT_RESOURCE_PURPLE,
      }}
    >
      {children}
    </div>
  )
}

/**
 * One seat. Deliberately does NOT repeat the party name — on a group dossier
 * every row would say the same word, which is noise, not information. The
 * county is the line that actually distinguishes one seat from the next.
 */
function RosterCard({ member }: { readonly member: ParliamentMember }) {
  return (
    <Link
      to="/parlament/membri/$memberId"
      search={parliamentSiteKeys as never}
      params={{ memberId: member.memberId }}
      className={cn(
        groupCardClassName,
        'block p-4 transition-colors hover:bg-parliament-surface',
      )}
    >
      <p className="font-bold leading-tight">
        {formatMemberName(member.firstName, member.lastName)}
      </p>
      <p className={cn(groupMutedTextClassName, 'mt-1')}>
        {holdsMinoritySeat(member) ? t`Minoritățile naționale` : member.judetName || t`Circumscripție nespecificată`}
      </p>
      {member.isCurrent === false ? (
        <span
          className={cn(
            groupBadgeClassName,
            'mt-2 border-parliament-muted text-parliament-muted',
          )}
        >
          {t`Mandat încheiat`}
        </span>
      ) : null}
    </Link>
  )
}

/** Group dossier at /parlament/grupuri/$groupId */
export function ParliamentGroupDetailPage({ groupId }: Props) {
  const rawSearch = useSearch({ strict: false }) as Record<string, unknown>
  const search = parseGroupDetailSearch(rawSearch)
  const navigate = useNavigate()

  const legislature = resolveGroupLegislature(search)
  const isCurrentTerm = isCurrentLegislature(legislature)

  // TWO identity reads. The shown term supplies that term's seat count; the
  // latest term supplies a heading that survives a term the group did not sit
  // in — `parliamentGroups` returns a DIFFERENT SET per legislature (11 groups
  // today, 8 in 2016, 18 in 1992), so a null here means "held no seats then",
  // not "no such group". On the current term both resolve to one cache entry.
  const term = useParliamentGroup(groupId, legislature)
  const latest = useParliamentGroup(groupId, LATEST_LEGISLATURE)
  const termGroup = term.data
  const identity = termGroup === null ? latest : term
  const group = identity.data

  // `isError` is carried, not swallowed. A failed roster read defaults `data` to
  // [], and the historical empty state would then report "this group held no
  // mandates in <term>" — a claim about Parliament made out of a network
  // failure. Same rule as the bill dossier: a FAILED READ is not an absence.
  const {
    data: members = [],
    isPending: membersLoading,
    isError: membersError,
    refetch: refetchMembers,
  } = useParliamentGroupMembers(groupId, legislature)

  // Computed once per mount so the cached rows and the window printed on screen
  // can never describe different spans of time.
  const window = useMemo(() => cohesionWindow(new Date()), [])
  const {
    data: cohesionRows,
    isLoading: cohesionLoading,
    isError: cohesionError,
  } = useParliamentGroupCohesion(group?.chamber, window)

  const counties = useMemo(() => buildCountyFacets(members), [members])
  // Depend on the PRIMITIVES, not on `search` — `parseGroupDetailSearch` returns
  // a fresh object every render, so an object dep would recompute the roster on
  // every keystroke's re-render whether or not a filter actually changed.
  const roster = useMemo(
    () => selectRosterMembers(members, { q: search.q, judet: search.judet }),
    [members, search.q, search.judet],
  )

  // A cleared name field starts anew: a name still being typed must not come back into the address.
  const [clearCount, setClearCount] = useState(0)
  const setFilter = (patch: Record<string, string | undefined>) => {
    void navigate({
      to: '/parlament/grupuri/$groupId',
      params: { groupId },
      search: (prev: Record<string, unknown>) => {
        const next = { ...prev, ...patch }
        for (const [key, value] of Object.entries(next)) {
          if (!value) delete next[key]
        }
        return next
      },
      replace: true,
    })
  }

  // The fallback read has to settle too, or a group absent from the shown term
  // flashes "not found" before its current-term identity arrives.
  if (identity.isError) {
    return (
      <ParliamentLoadErrorPage
        wayBack="grupuri"
        title={t`Grupul parlamentar nu a putut fi încărcat`}
        description={t`Serviciul de date nu a răspuns. Încearcă din nou în câteva momente.`}
        onRetry={() => void identity.refetch()}
      />
    )
  }
  if (identity.isPending) {
    return <ParliamentGroupDetailSkeleton />
  }

  if (!group) {
    // A group with no seats in the SITTING term (a historical-only group such
    // as PSDR, last seated in 1992) resolves to null on both reads, and the
    // picker lives further down the page — so without a way back the reader is
    // stranded on a terminal "not found" for a group that demonstrably existed.
    // Offer the return to the current term, and do not assert the group is
    // unknown when all we know is that it did not sit in the term asked for.
    return (
      <div className="min-h-screen" style={{ backgroundColor: GROUP_SURFACE }}>
        <div className={cn(groupPageContainerClassName, 'py-10')}>
          <Link to="/parlament/grupuri" search={parliamentSiteKeys as never} activeOptions={PARLIAMENT_EXACT_PATH_ACTIVE} className="text-sm underline">
            ‹ {t`Toate grupurile`}
          </Link>
          {isCurrentTerm ? (
            <p className="mt-4">{t`Grupul parlamentar nu a fost găsit.`}</p>
          ) : (
            <>
              <p className="mt-4">
                {t`Acest grup nu a deținut mandate în legislatura ${legislature}.`}
              </p>
              <Link
                to="/parlament/grupuri/$groupId"
                params={{ groupId }}
                search={parliamentSiteKeys as never}
                className="mt-3 inline-block text-sm font-semibold underline underline-offset-2"
              >
                {t`Vezi legislatura ${LATEST_LEGISLATURE}`}
              </Link>
            </>
          )}
        </div>
      </div>
    )
  }

  const heroColor = groupChamberColor(group.chamber)
  const cohesionRow = matchCohesionRow(group.name, cohesionRows)
  // `parliamentGroups.memberCount` counts every MANDATE of the legislature,
  // while the roster is scoped to seats currently held. The difference is the
  // seats that ended mid-term — named here rather than left as an unexplained
  // gap between the headline number and the number of cards below it.
  //
  // ONLY on the sitting term. A past term's roster is already every mandate it
  // held (no `current` filter), so the difference is structurally 0; and when
  // the group did not sit in the shown term at all, `group` is the CURRENT-term
  // fallback, whose count would be subtracted from an unrelated roster.
  // A failed roster read makes `members` [], which would turn the whole seat
  // count into "ended mandates" (93 for PSD) — a fabricated number.
  const rosterReady = !membersLoading && !membersError
  const endedSeats =
    isCurrentTerm && termGroup && rosterReady
      ? Math.max(0, termGroup.memberCount - members.length)
      : 0
  const filtersActive = Boolean(search.q || search.judet)

  return (
    <div className="min-h-screen" style={{ backgroundColor: GROUP_SURFACE }}>
      <nav
        className="py-3 text-sm text-white"
        style={{ backgroundColor: GROUP_BREADCRUMB_BG }}
        aria-label={t`Ești aici`}
      >
        <div className={groupPageContainerClassName}>
          <ol className="flex flex-wrap items-center gap-1">
            <li>
              <Link
                to="/parlament"
                search={parliamentSiteKeys as never}
                activeOptions={PARLIAMENT_EXACT_PATH_ACTIVE}
                className="hover:underline"
              >
                {t`Parlament`}
              </Link>
            </li>
            <li aria-hidden className="opacity-70">
              ›
            </li>
            <li>
              <Link to="/parlament/grupuri" search={parliamentSiteKeys as never} activeOptions={PARLIAMENT_EXACT_PATH_ACTIVE} className="hover:underline">
                {t`Grupuri`}
              </Link>
            </li>
            <li aria-hidden className="opacity-70">
              ›
            </li>
            <li className="min-w-0 truncate font-semibold" aria-current="page">
              {group.name}
            </li>
          </ol>
        </div>
      </nav>

      <section className="py-8 text-white" style={{ backgroundColor: heroColor }}>
        <div className={groupPageContainerClassName}>
          <h1 tabIndex={-1} className="text-2xl font-bold leading-tight sm:text-3xl lg:text-[2rem] focus:outline-none">
            {group.name}
          </h1>
          <p className="mt-3 text-base text-white/90">
            {getChamberLabel(group.chamber)} · {t`Legislatura ${legislature}`}
          </p>

          {rosterReady ? (
            <div className="mt-6 flex flex-wrap gap-x-10 gap-y-4">
              {/* "active" is a claim about TODAY, so it is only made about the
                  sitting term. A past term's roster is every seat it held, which
                  is a different number and a different statement. */}
              <StatBlock
                value={members.length.toLocaleString('ro-RO')}
                label={
                  isCurrentTerm
                    ? members.length === 1
                      ? t`mandat activ`
                      : t`mandate active`
                    : members.length === 1
                      ? t`mandat`
                      : t`mandate`
                }
              />
              <StatBlock
                value={counties.length.toLocaleString('ro-RO')}
                label={
                  counties.length === 1
                    ? t`circumscripție`
                    : t`circumscripții reprezentate`
                }
              />
              {endedSeats > 0 ? (
                <StatBlock
                  value={endedSeats.toLocaleString('ro-RO')}
                  label={
                    endedSeats === 1 ? t`mandat încheiat` : t`mandate încheiate`
                  }
                />
              ) : null}
            </div>
          ) : null}
        </div>
      </section>

      <div className={cn(groupPageContainerClassName, 'space-y-10 py-8')}>
        {/* The cohesion window is a RECENT span of votes ending today, so it
            describes the sitting term whatever the picker says. Rather than
            print a current-term statistic under a 2016 heading, the panel is
            withheld — a historical cohesion figure needs a window bounded by
            that term, which is a different query. */}
        {isCurrentTerm ? (
          <section className="space-y-4">
            <div>
              <h2 className={groupSectionTitleClassName}>{t`Cum a votat grupul`}</h2>
              <p className={cn(groupMutedTextClassName, 'mt-1')}>
                {t`Repartiția voturilor exprimate de membrii grupului, pe un interval mărginit de voturi.`}
              </p>
            </div>
            <ParliamentGroupCohesionPanel
              groupName={group.name}
              chamber={group.chamber}
              row={cohesionRow}
              rows={cohesionRows}
              window={window}
              isLoading={cohesionLoading}
              isError={cohesionError}
            />
          </section>
        ) : null}

        <section className="space-y-4">
          <div>
            <h2 className={groupSectionTitleClassName}>{t`Componență`}</h2>
            <p className={cn(groupMutedTextClassName, 'mt-1')}>
              {isCurrentTerm
                ? t`Mandatele deținute în prezent de acest grup, în legislatura ${legislature}.`
                : t`Mandatele pe care fișa lor le atribuie acestui grup în legislatura ${legislature}, inclusiv cele încheiate pe parcursul ei.`}
            </p>
          </div>

          <div className={cn(groupCardClassName, 'p-4 sm:p-5')}>
            <div className="flex flex-col gap-3 sm:flex-row">
              <div className="sm:w-44">
                <label
                  htmlFor="group-roster-legislature"
                  className={cn(groupEyebrowClassName, 'block')}
                >
                  {t`Legislatura`}
                </label>
                <select
                  id="group-roster-legislature"
                  value={legislature}
                  onChange={(event) =>
                    setFilter({
                      // The sitting term leaves no param behind, so the plain
                      // URL stays the canonical one for the page.
                      legislatura:
                        event.target.value === LATEST_LEGISLATURE
                          ? undefined
                          : event.target.value,
                      // The county facet is derived from the roster on screen, so
                      // a slug picked in one term can name nothing in another —
                      // it is cleared rather than left filtering to zero.
                      judet: undefined,
                    })
                  }
                  className={cn(groupControlClassName, 'mt-1.5 w-full px-3 dark:scheme-dark')}
                >
                  {PARLIAMENT_LEGISLATURE_YEARS.map((year) => (
                    <option key={year} value={year}>
                      {year === LATEST_LEGISLATURE ? t`${year} (curentă)` : year}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex-1">
                <label
                  htmlFor="group-roster-search"
                  className={cn(groupEyebrowClassName, 'block')}
                >
                  {t`Caută după nume`}
                </label>
                <RosterNameField key={clearCount} value={search.q} onCommit={(q) => setFilter({ q })} />
              </div>
              <div className="sm:w-64">
                <label
                  htmlFor="group-roster-county"
                  className={cn(groupEyebrowClassName, 'block')}
                >
                  {t`Circumscripție`}
                </label>
                {/* A native select: 40 options, and the OS picker is the most
                    usable control for that on a phone. */}
                <select
                  id="group-roster-county"
                  value={search.judet ?? ''}
                  onChange={(event) => setFilter({ judet: event.target.value })}
                  className={cn(groupControlClassName, 'mt-1.5 w-full px-3 dark:scheme-dark')}
                >
                  <option value="">{rosterReady ? t`Toate (${members.length})` : t`Toate`}</option>
                  {counties.map((county) => (
                    <option key={county.slug} value={county.slug}>
                      {county.name} ({county.count})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-parliament-border pt-3">
              {!membersError ? (
                <p className={groupMutedTextClassName}>
                  {membersLoading ? t`Se încarcă lista…` : t`${roster.length} din ${members.length} mandate`}
                </p>
              ) : null}
              {filtersActive ? (
                <button
                  type="button"
                  onClick={() => {
                    setFilter({ q: undefined, judet: undefined })
                    setClearCount((count) => count + 1)
                  }}
                  className="text-sm font-semibold underline underline-offset-2"
                >
                  {t`Șterge filtrele`}
                </button>
              ) : null}
            </div>
          </div>

          {membersLoading ? (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {Array.from({ length: 9 }, (_, index) => (
                <div
                  key={index}
                  className={cn(groupCardClassName, 'h-[5.5rem] animate-pulse')}
                />
              ))}
            </div>
          ) : membersError ? (
            <div className={cn(groupCardClassName, 'p-5 sm:p-6 space-y-3')}>
              <p className={groupMutedTextClassName}>
                {t`Lista de mandate nu a putut fi încărcată. Grupul poate avea mandate în legislatura ${legislature}. Încearcă din nou în câteva momente.`}
              </p>
              <button
                type="button"
                onClick={() => void refetchMembers()}
                className="text-sm font-semibold underline underline-offset-2"
              >
                {t`Reîncearcă`}
              </button>
            </div>
          ) : roster.length === 0 ? (
            <div className={cn(groupCardClassName, 'p-5 sm:p-6')}>
              {/* An empty roster has three very different causes, and saying the
                  wrong one misinforms: the read failed (handled above), the
                  filters excluded everything, or the group held no seats in the
                  chosen term (the group set changes every legislature). */}
              <p className={groupMutedTextClassName}>
                {members.length === 0
                  ? t`Acest grup nu a deținut mandate în legislatura ${legislature}.`
                  : t`Niciun mandat nu corespunde filtrelor alese.`}
              </p>
            </div>
          ) : (
            <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {roster.map((member) => (
                <li key={member.memberId}>
                  <RosterCard member={member} />
                </li>
              ))}
            </ul>
          )}
        </section>

        <GroupNotice>
          {t`Datele provin din nomenclatorul de grupuri parlamentare și din rezultatele de vot publicate de Camera Deputaților și Senat.`}{' '}
          {isCurrentTerm
            ? t`Componența este cea a mandatelor active din legislatura ${legislature}; mandatele încheiate în timpul legislaturii nu apar în listă, dar voturile lor rămân înregistrate pe profilul fiecărui parlamentar.`
            : t`Pentru legislatura ${legislature} sunt afișate mandatele pe care fișa lor le atribuie acestui grup, inclusiv cele încheiate pe parcursul legislaturii. Fișa reține o singură apartenență per mandat, așa că un parlamentar care a schimbat grupul în cursul legislaturii apare o singură dată, la grupul din fișă — nu la fiecare grup pe care l-a reprezentat.`}
        </GroupNotice>
      </div>
      <ParliamentToTopButton />
    </div>
  )
}
