import { Fragment, type ReactNode } from 'react'
import { Link } from '@tanstack/react-router'
import type { MessageDescriptor } from '@lingui/core'
import { msg, plural, t } from '@lingui/core/macro'
import { Trans, useLingui } from '@lingui/react/macro'
import { ChevronDown } from 'lucide-react'
import { SHOW_MORE_CLASS } from '@/features/procurement/components/home/home-chrome'
import { HubPending } from '@/features/statistics/components/hub/hub-chrome'
import { cn } from '@/lib/utils'
import type { ParliamentCommittee } from '@/schemas/parliament'
import { mergeListSearch, useListSearchUpdate } from '../hooks/use-list-search-update'
import { useCommitteesList, type CommitteesListModel } from '../hooks/use-committees-list'
import { withParliamentSiteKeys } from '../lib/parliament-list-address'
import {
  COMMITTEES_NUMBER_KEYS,
  committeesAddressPatch,
  resolveCommitteesListSearch,
  type CommitteesListSearch,
} from '../lib/committees-list-search'
import {
  UNTYPED_COMMITTEE,
  splitCommitteeName,
  type CommitteeChamberColumn,
  type CommitteeChamberId,
  type CommitteesChambersView,
} from '../lib/committees-list-view'
import { ChamberMark } from './chamber-mark'
import { CommitteesListControls } from './committees-list-controls'

/**
 * `/parlament/comisii`, design A (owner, 9 Dec 2026): chamber by chamber. On a desktop the Camera and the Senate stand
 * side by side; the type is a small caption over its rows; a row is the committee's name alone, a link to its page.
 * One chamber picked: its list in two columns. "Toate legislaturile": one closed section per legislature, the latest
 * open (a search opens every section it matches).
 */

const committeeCount = (count: number): string => plural(count, { one: '# comisie', few: '# comisii', other: '# de comisii' })

// A list whose rows may run in two columns: the rule under each row, not between rows, so a column's first row has none over it.
const COLUMN_LIST = 'border-t border-border/70'
const COLUMN_ROW = 'break-inside-avoid border-b border-border/70'
// 44 px on touch; a mouse from `sm` gets the denser row.
const ROW_CLASS = 'group flex min-h-11 items-center px-1 py-3 transition-colors hover:bg-muted/40 sm:pointer-fine:min-h-0 sm:pointer-fine:py-2'

const TYPE_CAPTION: Readonly<Record<string, MessageDescriptor>> = {
  permanent: msg`Permanente`,
  joint: msg({ message: 'Comune', context: 'committee type' }),
  special: msg`Speciale`,
  [UNTYPED_COMMITTEE]: msg`Tip nepublicat`,
}

const CHAMBER_MARK: Readonly<Record<CommitteeChamberId, 'camera' | 'senat'>> = { camera_deputatilor: 'camera', senat: 'senat' }

/** The name as published; a long one (they reach 400 characters) is cut at three lines, and the row's `title` has all of it. */
function CommitteeName({ name }: { readonly name: string }) {
  const { lead, rest } = splitCommitteeName(name)
  return (
    <span className="line-clamp-3 min-w-0 text-sm leading-snug">
      {lead ? <span className="text-muted-foreground">{lead}</span> : null}
      <span className="font-medium text-foreground group-hover:underline group-hover:underline-offset-4">{rest}</span>
    </span>
  )
}

function NameRows({ rows, columns }: { readonly rows: readonly ParliamentCommittee[]; readonly columns: boolean }) {
  return (
    <ul className={cn(COLUMN_LIST, columns && 'lg:columns-2 lg:gap-x-8')}>
      {rows.map((committee) => (
        <li key={committee.committeeKey} className={COLUMN_ROW}>
          <Link
            to="/parlament/comisii/$committeeKey"
            params={{ committeeKey: committee.committeeKey }}
            search={withParliamentSiteKeys({}) as never}
            title={committee.name}
            className={ROW_CLASS}
          >
            <CommitteeName name={committee.name} />
          </Link>
        </li>
      ))}
    </ul>
  )
}

/** One chamber's committees: the chamber and its count, then its types, each a short caption over its rows. */
function ChamberColumn({ column, nested, columns }: { readonly column: CommitteeChamberColumn; readonly nested: boolean; readonly columns: boolean }) {
  const { i18n } = useLingui()
  const Heading = nested ? 'h3' : 'h2'
  const Caption = nested ? 'h4' : 'h3'
  return (
    <section className="min-w-0">
      <Heading className="flex items-baseline gap-2.5 text-base font-semibold text-foreground">
        <ChamberMark chamber={CHAMBER_MARK[column.chamber]} className="text-base text-foreground" />
        <span className="text-sm font-normal tabular-nums text-muted-foreground">{committeeCount(column.total)}</span>
      </Heading>
      {column.total === 0 ? (
        <p className="mt-3 border-y border-border/70 py-3 text-sm text-muted-foreground">
          <Trans>Nicio comisie a acestei Camere la filtrele alese.</Trans>
        </p>
      ) : (
        column.groups.map((group) => {
          const caption = TYPE_CAPTION[group.type]
          return (
          <div key={group.type} className="mt-5 first-of-type:mt-3">
            <Caption className="mb-1.5 flex items-baseline gap-2 text-xs font-medium text-muted-foreground">
              {/* A type the app has no word for is printed as served. */}
              {caption ? i18n._(caption) : group.type}
              <span className="tabular-nums">{group.rows.length}</span>
            </Caption>
            <NameRows rows={group.rows} columns={columns} />
          </div>
          )
        })
      )}
    </section>
  )
}

function ChambersView({ view, nested }: { readonly view: CommitteesChambersView; readonly nested: boolean }) {
  const pair = view.columns.length > 1
  return (
    <div className={cn('grid grid-cols-1 gap-x-8 gap-y-10', pair && 'lg:grid-cols-2')}>
      {view.columns.map((column) => (
        <ChamberColumn key={column.chamber} column={column} nested={nested} columns={!pair} />
      ))}
    </div>
  )
}

/**
 * "Toate legislaturile": one section per legislature, the latest first and open; the rest open on a tap, so the page
 * is ten rows tall and not seven hundred. A search opens every section that has a match.
 */
function LegislatureSections({ model }: { readonly model: CommitteesListModel }) {
  const openEvery = Boolean(model.search.q)
  return (
    <div className="border-b border-border/70">
      {model.sections.map(({ legislature, view }, index) => {
        const name = legislature ? t`Legislatura ${legislature}` : t`Fără legislatură publicată`
        return (
          // The key makes a section follow the search (opened by it, closed again without it); a reader's own taps stay.
          <Fragment key={`${legislature}-${String(openEvery)}`}>
            {/* A heading inside `<summary>` is no heading to a screen reader (the summary is a button): it stands before it, for them. */}
            <h2 className="sr-only">{name}</h2>
            <details open={openEvery || index === 0} className="group/leg border-t border-border/70">
              <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-4 px-1 py-2 hover:bg-muted/40 [&::-webkit-details-marker]:hidden">
                <span className="text-base font-semibold text-foreground">{name}</span>
                <span className="flex items-center gap-3 text-sm tabular-nums text-muted-foreground">
                  {committeeCount(view.total)}
                  <ChevronDown aria-hidden="true" className="size-4 transition-transform group-open/leg:rotate-180" />
                </span>
              </summary>
              {/* The site gives a `details` body a left margin; a list keeps the page's edge. */}
              <div className="ml-0! pb-8 pt-3">
                <ChambersView view={view} nested />
              </div>
            </details>
          </Fragment>
        )
      })}
    </div>
  )
}

/** A link that changes some of the list's keys and keeps the rest (the language included). */
function ListKeysLink({ patch, className, children }: { readonly patch: Record<string, string | undefined>; readonly className?: string; readonly children: ReactNode }) {
  return (
    <Link to="." activeOptions={{ exact: true }} search={((previous: Record<string, unknown>) => mergeListSearch(previous, patch)) as never} resetScroll={false} className={className}>
      {children}
    </Link>
  )
}

const RETRY_CLASS = 'mt-3 inline-flex min-h-11 items-center rounded-sm border px-3 text-sm font-medium text-foreground transition-colors hover:bg-muted sm:pointer-fine:min-h-9'

/** A failed read is not an empty Parliament: it says which list is missing and offers the retry. */
function FailedReads({ model }: { readonly model: CommitteesListModel }) {
  if (model.failed.length === 0) return null
  const onlyOne = model.chambers.length > 0 ? model.failed[0]?.chamber : undefined
  const title =
    onlyOne === 'senat'
      ? t`Comisiile Senatului nu au putut fi încărcate`
      : onlyOne === 'camera_deputatilor'
        ? t`Comisiile Camerei Deputaților nu au putut fi încărcate`
        : t`Lista comisiilor nu a putut fi încărcată`
  return (
    <div role="alert" className="mb-6 border-y border-border/70 py-4">
      <p className="text-sm font-semibold text-foreground">{title}</p>
      <p className="mt-1 text-sm text-muted-foreground">
        <Trans>Este o eroare temporară a serviciului de date, nu o listă goală.</Trans>
      </p>
      <button
        type="button"
        className={RETRY_CLASS}
        onClick={() => {
          for (const read of model.failed) read.retry()
        }}
      >
        <Trans>Reîncearcă</Trans>
      </button>
    </div>
  )
}

function EmptyList({ q }: { readonly q: string | undefined }) {
  return (
    <div className="border-y border-border/70 py-6">
      <p className="text-base font-semibold text-foreground">
        <Trans>Nicio comisie nu corespunde filtrelor</Trans>
      </p>
      <p className="mt-1 text-sm text-muted-foreground">
        {q ? t`Niciun nume nu conține „${q}” la filtrele curente.` : t`Încearcă altă legislatură, altă cameră sau alt tip de comisie.`}
      </p>
      <ListKeysLink patch={committeesAddressPatch({ chamber: 'all', tip: 'all', q: undefined })} className={SHOW_MORE_CLASS}>
        <Trans>Șterge filtrele</Trans>
      </ListKeysLink>
    </div>
  )
}

function UntypedNote({ count }: { readonly count: number }) {
  return (
    <div className="mt-6">
      <p className="max-w-[60ch] text-sm leading-relaxed text-muted-foreground">
        {plural(count, {
          one: '# comisie din această listă nu are tipul publicat și nu apare la acest filtru.',
          few: '# comisii din această listă nu au tipul publicat și nu apar la acest filtru.',
          other: '# de comisii din această listă nu au tipul publicat și nu apar la acest filtru.',
        })}
      </p>
      <ListKeysLink patch={committeesAddressPatch({ tip: 'all' })} className={cn(SHOW_MORE_CLASS, 'mt-0')}>
        <Trans>Arată toate tipurile</Trans>
      </ListKeysLink>
    </div>
  )
}

/**
 * The list under the controls, in every state: read in progress, a read failed, nothing passes the filters, or the rows.
 * While a read has failed, „nothing passes the filters" is not known: the failure stands alone.
 */
function CommitteesBody({ model }: { readonly model: CommitteesListModel }) {
  if (model.isLoading) {
    return (
      <div role="status" aria-busy="true" aria-label={t`Se încarcă lista de comisii`}>
        <HubPending rows={10} className="space-y-3" />
      </div>
    )
  }
  return (
    <>
      <FailedReads model={model} />
      {model.chambers.length === 0 ? null : (
        <div aria-busy={model.isUpdating || undefined} className={cn('transition-opacity', model.isUpdating && 'opacity-60')}>
          {model.total === 0 ? (model.failed.length === 0 ? <EmptyList q={model.search.q} /> : null) : model.single ? <ChambersView view={model.view} nested={false} /> : <LegislatureSections model={model} />}
        </div>
      )}
      {model.untypedHidden > 0 ? <UntypedNote count={model.untypedHidden} /> : null}
      {/* A read that held more than its page (none does today: 702 rows in a page of 1000) is said to be a part. */}
      {model.hasMore ? (
        <p className="mt-6 max-w-[60ch] text-sm text-muted-foreground">
          <Trans>Lista arată doar o parte din comisii. Restrânge căutarea pentru a le vedea pe celelalte.</Trans>
        </p>
      ) : null}
    </>
  )
}

/** The Comisii list: its controls, then its rows. `search` is the route's validated address. */
export function CommitteesChambersList({ search }: { readonly search: CommitteesListSearch }) {
  const resolved = resolveCommitteesListSearch(search)
  const update = useListSearchUpdate({ numberKeys: COMMITTEES_NUMBER_KEYS })
  const model = useCommitteesList(resolved)
  return (
    <>
      <CommitteesListControls search={resolved} update={update} />
      <div className="mt-8">
        <CommitteesBody model={model} />
      </div>
    </>
  )
}
