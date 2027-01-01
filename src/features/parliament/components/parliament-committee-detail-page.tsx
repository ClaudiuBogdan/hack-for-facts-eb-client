import { i18n } from '@lingui/core'
import { plural, t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { useMemo, useState } from 'react'
import { Download, ExternalLink, Search } from 'lucide-react'
import { Link } from '@tanstack/react-router'
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@/components/ui/accordion'
import { SignInToSeeMore } from '@/components/auth/sign-in-to-see-more'
import { usePagingGate } from '@/components/auth/use-paging-gate'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { cn } from '@/lib/utils'
import type { SupportedLocale } from '@/lib/i18n'
import type {
  ParliamentBillSummary,
  ParliamentCommitteeDetail,
  ParliamentCommitteeDocument,
  ParliamentCommitteeMembership,
} from '@/schemas/parliament'
import {
  useParliamentCommittee,
  useParliamentCommitteeDocuments,
} from '../hooks/use-parliament-data'
import { useDebouncedCommit } from '../hooks/use-debounced-commit'
import { useParliamentLocale } from '../hooks/use-parliament-locale'
import {
  committeeChamberLabel,
  committeeRoleLabel,
  formatCommitteeDate,
} from '../lib/committee-format'
import { BILL_STATUSES, type BillStatus } from '../api/graphql/parliament-bills-list-queries'
import { matchesBillReference } from '../lib/bill-reference-search'
import { STATUS_WORD } from '../lib/bills-list-labels'
import { COMMITTEE_TYPE_BADGES } from '../lib/committee-browse-search'
import { getRecordTitle, parliamentIntlLocale } from '../lib/formatting'
import { listReadFailure } from '../lib/list-read-failure'
import { PARLIAMENT_EXACT_PATH_ACTIVE } from '../lib/parliament-bar'
import { COMMITTEE_WORDS_MAX, type CommitteeBillsSearch, type CommitteeBillStage } from '../lib/record-page-search'
import { parliamentSiteKeys } from '../lib/parliament-list-address'
import { foldText } from '../lib/text-fold'
import {
  COMMITTEE_BREADCRUMB_BG,
  COMMITTEE_NOTICE_BG,
  COMMITTEE_SURFACE,
  committeeCardClassName,
  committeeChamberColor,
  committeeControlClassName,
  committeeGroupHeadingClassName,
  committeeMutedTextClassName,
  committeeNoticeClassName,
  committeePageContainerClassName,
  committeeSectionTitleClassName,
  PARLIAMENT_RESOURCE_PURPLE,
} from '../lib/committee-theme'
import { ListLaterPageFailed } from './list-later-page-failed'
import { ParliamentToTopButton } from './parliament-to-top-button'
import { ParliamentCardChevron } from './parliament-card-chevron'

/**
 * The page's words go through Lingui, and its dates and counts follow the page's language
 * (`useParliamentLocale`). Names, titles, group names and document types are the source's and print as served.
 */
type Props = {
  readonly committeeKey: string
  /** What the address narrows the bills by, and the way to write a change there: the address decides what is shown. */
  readonly bills?: CommitteeBillsSearch
  readonly onBills?: (change: CommitteeBillsSearch) => void
}

/** The stage in the address, in the words of the bills list's, against the server's. */
const STATUS_IN_ADDRESS: Readonly<Record<BillStatus, CommitteeBillStage>> = {
  in_progress: 'lucru',
  promulgated: 'promulgat',
  rejected: 'respins',
  withdrawn: 'retras',
  lapsed: 'clasat',
  unknown: 'necunoscut',
}

/** Bills shown before the reader asks for the rest. */
const BILLS_PREVIEW = 10

/** Bureau roles, in the order the institution ranks them. */
const BUREAU_ROLE_ORDER: readonly string[] = [
  'presedinte',
  'vicepresedinte',
  'secretar',
]

function isHttp(url: string | undefined): url is string {
  return Boolean(url && /^https?:\/\//i.test(url))
}

function membershipInterval(m: ParliamentCommitteeMembership, locale: SupportedLocale): string | null {
  const from = formatCommitteeDate(m.joinedDate, locale)
  const to = formatCommitteeDate(m.leftDate, locale)
  if (from && to) return `${from} – ${to}`
  if (from) return t`din ${from}`
  if (to) return t`până la ${to}`
  return null
}

/** The name slot NEVER carries a fabricated placeholder — link, plain, or em-dash. */
function MemberName({ membership }: { readonly membership: ParliamentCommitteeMembership }) {
  const member = membership.member
  if (member?.mandateKey && member.fullName) {
    return (
      <Link
        to="/parlament/membri/$memberId"
        search={parliamentSiteKeys as never}
        params={{ memberId: member.mandateKey }}
        className="text-base font-bold text-[#1d70b8] underline-offset-2 hover:underline"
      >
        {member.fullName}
      </Link>
    )
  }
  if (member?.fullName) {
    return (
      <span className="text-base font-semibold text-[#0b0c0c] dark:text-[var(--pnrr-fg)]">
        {member.fullName}
      </span>
    )
  }
  return (
    <span className={committeeMutedTextClassName} aria-label={t`Mandat neasociat unui profil`}>
      —
    </span>
  )
}

function BureauCard({ membership }: { readonly membership: ParliamentCommitteeMembership }) {
  const interval = membershipInterval(membership, useParliamentLocale())
  return (
    <div className={cn(committeeCardClassName, 'p-4')}>
      <p className={committeeGroupHeadingClassName}>
        {committeeRoleLabel(membership.role)}
      </p>
      <div className="mt-1.5">
        <MemberName membership={membership} />
      </div>
      <p className={cn('mt-1', committeeMutedTextClassName)}>
        {[membership.member?.groupName, interval].filter(Boolean).join(' · ')}
      </p>
    </div>
  )
}

function RosterRow({ membership }: { readonly membership: ParliamentCommitteeMembership }) {
  const interval = membershipInterval(membership, useParliamentLocale())
  return (
    <li className="flex flex-col gap-1 border-b border-[#dee0e2] py-2.5 last:border-b-0 sm:flex-row sm:items-baseline sm:justify-between sm:gap-4 dark:border-[var(--pnrr-border)]/60">
      <MemberName membership={membership} />
      {interval ? (
        <span className={cn('shrink-0 tabular-nums', committeeMutedTextClassName)}>
          {interval}
        </span>
      ) : null}
    </li>
  )
}

function LinkedBillRow({ bill }: { readonly bill: ParliamentBillSummary }) {
  return (
    <Link
      to="/parlament/proiecte/$billId"
      search={parliamentSiteKeys as never}
      params={{ billId: bill.billId }}
      className={cn(
        committeeCardClassName,
        'group flex items-center justify-between gap-4 p-4 transition-colors hover:bg-[#f8f8f8] dark:hover:bg-[var(--pnrr-hover)]',
      )}
    >
      <div className="min-w-0">
        <p className="text-base font-bold text-[#1d70b8] underline-offset-2 group-hover:underline">
          {getRecordTitle(bill)}
        </p>
        <p className={cn('mt-1 tabular-nums', committeeMutedTextClassName)}>
          {bill.number}
        </p>
      </div>
      <ParliamentCardChevron className="shrink-0" />
    </Link>
  )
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

/** Group the roster by parliamentary group, largest delegation first; a member with no group goes under `unaffiliated`. */
function groupRoster(
  members: readonly ParliamentCommitteeMembership[],
  unaffiliated: string,
): ReadonlyArray<readonly [string, ParliamentCommitteeMembership[]]> {
  const byGroup = new Map<string, ParliamentCommitteeMembership[]>()
  for (const membership of members) {
    const key = membership.member?.groupName ?? unaffiliated
    byGroup.set(key, [...(byGroup.get(key) ?? []), membership])
  }
  return [...byGroup.entries()].sort((left, right) => {
    const bySize = right[1].length - left[1].length
    return bySize !== 0 ? bySize : left[0].localeCompare(right[0], 'ro')
  })
}

function CommitteeNotice({ children }: { readonly children: React.ReactNode }) {
  return (
    <div
      className={committeeNoticeClassName}
      style={{
        backgroundColor: COMMITTEE_NOTICE_BG,
        borderLeftColor: PARLIAMENT_RESOURCE_PURPLE,
      }}
    >
      {children}
    </div>
  )
}

/**
 * One committee document.
 *
 * Adapted from the bill documents tab with three changes the DATA forces, each
 * of which would otherwise print something the source never said:
 *  - no date line when the document carries none (1,980 of 2,056 Senate rows);
 *  - no type badge when the API serves none (every Senate row — the server
 *    suppresses a classifier that mislabelled a newsletter and a JPEG);
 *  - no download affordance when there is no file, only a link to the page the
 *    document lives on.
 */
function CommitteeDocumentRow({
  document,
  isSenate,
}: {
  readonly document: ParliamentCommitteeDocument
  readonly isSenate: boolean
}) {
  const locale = useParliamentLocale()
  const href = document.documentUrl ?? document.sourceUrl
  const label = document.title ?? t`Document fără titlu în sursă`
  const sourceLabel = isSenate ? t`Vezi pe senat.ro` : t`Vezi pe cdep.ro`
  // Every row's link reads "Descarcă" / "Vezi pe senat.ro" visually, which is
  // fine beside the title but useless in a screen reader's link list — twenty
  // identical "Descarcă" entries name nothing. The accessible name carries the
  // document.
  const linkLabel = document.documentUrl
    ? t`Descarcă ${label}`
    : `${sourceLabel}: ${label}`
  return (
    <div
      className={cn(
        committeeCardClassName,
        'flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between',
      )}
    >
      <div className="min-w-0">
        <p className="text-base font-bold text-[#512178] dark:text-[var(--pnrr-text)]">
          {label}
        </p>
        {document.publishedAt ? (
          <p className={cn('mt-1', committeeMutedTextClassName)}>
            {formatCommitteeDate(document.publishedAt, locale)}
          </p>
        ) : null}
        {document.docType ? (
          <span
            className="mt-2 inline-block border-2 border-[#0b0c0c] px-2 py-0.5 text-xs font-bold uppercase dark:border-[var(--pnrr-border)]"
          >
            {document.docType}
          </span>
        ) : null}
      </div>
      <Button
        asChild
        variant="outline"
        className="shrink-0 rounded-none border-2 border-[#1d70b8] text-[#1d70b8] hover:bg-[#1d70b8]/5"
      >
        <a
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={linkLabel}
        >
          {document.documentUrl ? (
            <>
              <Download className="mr-2 h-4 w-4" aria-hidden />
              {t`Descarcă`}
            </>
          ) : (
            <>
              <ExternalLink className="mr-2 h-4 w-4" aria-hidden />
              {sourceLabel}
            </>
          )}
        </a>
      </Button>
    </div>
  )
}

/**
 * One row per document, in the order the server sent them.
 *
 * `documentId` is the server's `committeeDocumentKey` — the primary key, so it
 * identifies the document rather than merely labelling it. First occurrence wins
 * because pages arrive newest-first and the earlier copy is the one whose
 * position in the list the reader has already scrolled past.
 */
function dedupeDocuments(
  documents: readonly ParliamentCommitteeDocument[],
): ParliamentCommitteeDocument[] {
  const seen = new Set<string>()
  return documents.filter((document) => {
    if (seen.has(document.documentId)) return false
    seen.add(document.documentId)
    return true
  })
}

function CommitteeDocumentsSection({
  committeeKey,
  isSenate,
}: {
  readonly committeeKey: string
  readonly isSenate: boolean
}) {
  const locale = useParliamentLocale()
  const { data, isPending, isError, error, isFetchNextPageError, isRefetching, hasNextPage, isFetchingNextPage, fetchNextPage } =
    useParliamentCommitteeDocuments(committeeKey)

  // Deduped at the FLATTEN boundary, first occurrence wins.
  //
  // The hook's stuck-cursor guard stops the loop, but it can only run AFTER the
  // repeated page has been fetched and appended — `getNextPageParam` reads the
  // page it is deciding about. So the cache legitimately holds one duplicate
  // page, and rendering it raw meant the same document twice: duplicate React
  // keys, and "afișate N" counting a document the reader can see only once.
  // The count is derived from this list for exactly that reason.
  const documents = dedupeDocuments(data?.pages.flatMap((page) => page.documents) ?? [])
  const shown = documents.length
  const readFailure = listReadFailure({ isError, error, isFetchNextPageError, isRefetching, rowCount: shown })
  // The API leaves this list open to everyone, so the gate is told of no further page: only a refusal closes it.
  const gate = usePagingGate({ hasMore: false, error })
  const total = (data?.pages[0]?.total ?? 0).toLocaleString(parliamentIntlLocale(locale))

  if (isPending) {
    return (
      <section className="space-y-4">
        <h2 className={committeeSectionTitleClassName}>{t`Documente`}</h2>
        {/* A bare Skeleton is invisible to a screen reader — the section just
            goes quiet. Announce that it is loading. */}
        <div role="status" aria-label={t`Se încarcă documentele comisiei`}>
          <Skeleton className="h-24 w-full rounded-none" />
        </div>
      </section>
    )
  }

  // A failed page is NOT "no documents" — saying so would tell the reader this
  // committee published nothing. The bills and roster above are unaffected,
  // which is why this section fetches separately. After a failed LATER page the
  // documents already read stay, with that page's own retry at the foot.
  if (readFailure === 'list') {
    return (
      <section className="space-y-4">
        <h2 className={committeeSectionTitleClassName}>{t`Documente`}</h2>
        <CommitteeNotice>
          <Trans>
            Documentele comisiei nu au putut fi încărcate. Restul paginii este
            neafectat; reîncărcați pagina pentru a încerca din nou.
          </Trans>
        </CommitteeNotice>
      </section>
    )
  }

  // A successful empty result is a FINDING, not an absence of the surface.
  // Returning null here made "this committee published nothing we hold" look
  // identical to "this page has no documents section" — and the reader cannot
  // tell those apart, so they assume the second. Distinct from the failure
  // notice above, which says the opposite thing.
  if (documents.length === 0) {
    return (
      <section className="space-y-4">
        <h2 className={committeeSectionTitleClassName}>{t`Documente`}</h2>
        <CommitteeNotice>
          <Trans>Nu am găsit documente publicate de această comisie în datele sursă.</Trans>
        </CommitteeNotice>
      </section>
    )
  }

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className={committeeSectionTitleClassName}>{t`Documente`}</h2>
        <span className={committeeMutedTextClassName}>
          <Trans>
            afișate <span className="tabular-nums">{shown}</span> din{' '}
            <span className="tabular-nums">{total}</span>
          </Trans>
        </span>
      </div>
      <div className="space-y-3">
        {documents.map((document) => (
          <CommitteeDocumentRow
            key={document.documentId}
            document={document}
            isSenate={isSenate}
          />
        ))}
      </div>
      {readFailure === 'later-page' ? (
        <ListLaterPageFailed onRetry={() => void fetchNextPage()} isRetrying={isFetchingNextPage} />
      ) : gate === 'sign-in' || gate === 'renew' ? (
        <SignInToSeeMore state={gate} />
      ) : hasNextPage ? (
        <Button
          type="button"
          variant="outline"
          className="h-11 w-full rounded-none border-2 border-[#0b0c0c] text-base font-normal dark:border-[var(--pnrr-border)]"
          disabled={isFetchingNextPage}
          onClick={() => void fetchNextPage()}
        >
          {isFetchingNextPage ? t`Se încarcă…` : t`Încarcă mai multe documente`}
        </Button>
      ) : null}
    </section>
  )
}

/** Committee detail at /parlament/comisii/$committeeKey */
export function ParliamentCommitteeDetailPage({ committeeKey, bills, onBills }: Props) {
  const { data: committee, isPending, isError, refetch } = useParliamentCommittee(committeeKey)
  const [showAllBills, setShowAllBills] = useState(false)
  // The rows follow each letter typed; the address follows the words.
  const { draft: billQuery, setDraft: setBillQuery } = useDebouncedCommit(bills?.q, (q) => onBills?.({ q }))
  const billStatus = BILL_STATUSES.find((status) => STATUS_IN_ADDRESS[status] === bills?.stadiu) ?? 'all'

  if (isPending) return <CommitteeDetailSkeleton />

  // A later read that fails leaves the committee (or its known absence) on screen.
  if (isError && committee === undefined) {
    return (
      <CommitteeShell>
        <div className={cn(committeeCardClassName, 'px-5 py-8')}>
          <p className="text-base font-bold">{t`Comisia nu a putut fi încărcată`}</p>
          <p className={cn('mt-2', committeeMutedTextClassName)}>
            {t`Serviciul de date nu a răspuns. Încearcă din nou în câteva momente.`}
          </p>
          <Button
            type="button"
            variant="outline"
            className="mt-4 h-10 rounded-none border-2"
            onClick={() => void refetch()}
          >
            {t`Reîncearcă`}
          </Button>
        </div>
      </CommitteeShell>
    )
  }

  if (!committee) {
    return (
      <CommitteeShell>
        <div className={cn(committeeCardClassName, 'px-5 py-8')}>
          <p className="text-base font-bold">{t`Comisia nu a fost găsită`}</p>
          <p className={cn('mt-2', committeeMutedTextClassName)}>
            {t`Adresa nu corespunde niciunei comisii publicate.`}
          </p>
        </div>
      </CommitteeShell>
    )
  }

  return (
    <CommitteeDossier
      committee={committee}
      showAllBills={showAllBills}
      onShowAllBills={() => setShowAllBills(true)}
      billQuery={billQuery}
      billStatus={billStatus}
      onBillQuery={(value) => {
        setBillQuery(value)
        setShowAllBills(false)
      }}
      onBillStatus={(value) => {
        const status = BILL_STATUSES.find((known) => known === value)
        setShowAllBills(false)
        onBills?.({ stadiu: status && STATUS_IN_ADDRESS[status] })
      }}
    />
  )
}

function CommitteeShell({
  children,
  chamber,
}: {
  readonly children: React.ReactNode
  readonly chamber?: string
}) {
  return (
    <div className="min-h-screen" style={{ backgroundColor: COMMITTEE_SURFACE }}>
      <nav
        className="py-3 text-sm text-white"
        style={{ backgroundColor: COMMITTEE_BREADCRUMB_BG }}
        aria-label={t`Ești aici`}
      >
        <div className={committeePageContainerClassName}>
          <ol className="flex flex-wrap items-center gap-1">
            <li>
              <Link to="/parlament" search={parliamentSiteKeys as never} activeOptions={PARLIAMENT_EXACT_PATH_ACTIVE} className="hover:underline">
                {t`Parlament`}
              </Link>
            </li>
            <li aria-hidden className="opacity-70">›</li>
            <li>
              <Link to="/parlament/comisii" search={parliamentSiteKeys as never} activeOptions={PARLIAMENT_EXACT_PATH_ACTIVE} className="hover:underline">
                {t`Comisii`}
              </Link>
            </li>
            {chamber ? (
              <>
                <li aria-hidden className="opacity-70">›</li>
                <li className="font-semibold" aria-current="page">
                  {committeeChamberLabel(chamber)}
                </li>
              </>
            ) : null}
          </ol>
        </div>
      </nav>
      <div className={cn(committeePageContainerClassName, 'py-8')}>{children}</div>
    </div>
  )
}

function CommitteeDetailSkeleton() {
  return (
    <div
      className="min-h-screen"
      style={{ backgroundColor: COMMITTEE_SURFACE }}
      aria-busy="true"
      aria-label={t`Se încarcă comisia`}
    >
      <div className="py-3" style={{ backgroundColor: COMMITTEE_BREADCRUMB_BG }}>
        <div className={committeePageContainerClassName}>
          <Skeleton className="h-4 w-56 rounded-none bg-white/30" />
        </div>
      </div>
      <section className="py-8 text-white" style={{ backgroundColor: committeeChamberColor(undefined) }}>
        <div className={committeePageContainerClassName}>
          <Skeleton className="h-8 w-full max-w-[34rem] rounded-none bg-white/25 sm:h-9" />
          <Skeleton className="mt-3 h-5 w-64 rounded-none bg-white/20" />
          <div className="mt-6 flex gap-10">
            {[0, 1, 2].map((stat) => (
              <div key={stat}>
                <Skeleton className="h-8 w-16 rounded-none bg-white/25" />
                <Skeleton className="mt-1 h-4 w-20 rounded-none bg-white/20" />
              </div>
            ))}
          </div>
        </div>
      </section>
      <div className={cn(committeePageContainerClassName, 'space-y-6 py-8')}>
        <Skeleton className="h-32 w-full rounded-none" />
        <Skeleton className="h-64 w-full rounded-none" />
      </div>
    </div>
  )
}

function CommitteeDossier({
  committee,
  showAllBills,
  onShowAllBills,
  billQuery,
  billStatus,
  onBillQuery,
  onBillStatus,
}: {
  readonly committee: ParliamentCommitteeDetail
  readonly showAllBills: boolean
  readonly onShowAllBills: () => void
  readonly billQuery: string
  readonly billStatus: string
  readonly onBillQuery: (value: string) => void
  readonly onBillStatus: (value: string) => void
}) {
  const locale = useParliamentLocale()
  const formatCount = (value: number) => value.toLocaleString(parliamentIntlLocale(locale))
  const heroColor = committeeChamberColor(committee.chamber)
  const isSenate = committee.chamber === 'senat'
  const typeBadge = committee.committeeType ? COMMITTEE_TYPE_BADGES[committee.committeeType] : undefined
  const legislature = committee.legislature

  const bureau = useMemo(
    () =>
      committee.members
        .filter((m) => m.isBureau || BUREAU_ROLE_ORDER.includes((m.role ?? '').toLowerCase()))
        .sort(
          (left, right) =>
            BUREAU_ROLE_ORDER.indexOf((left.role ?? '').toLowerCase()) -
            BUREAU_ROLE_ORDER.indexOf((right.role ?? '').toLowerCase()),
        ),
    [committee.members],
  )
  const bureauKeys = useMemo(
    () => new Set(bureau.map((m) => m.membershipKey)),
    [bureau],
  )
  const rank = useMemo(
    () => committee.members.filter((m) => !bureauKeys.has(m.membershipKey)),
    [committee.members, bureauKeys],
  )
  const unaffiliated = t`Neafiliat`
  const rosterGroups = useMemo(() => groupRoster(rank, unaffiliated), [rank, unaffiliated])

  // The facet options come from the bills actually loaded, so the control can
  // never offer a state that yields nothing, but for the one the address chose. The state is the server's own stage, in the words of the bills list:
  // this read has no steps, and a place guessed without them put rejected and withdrawn bills „La Camera Deputaților".
  const statusOptions = useMemo(() => {
    const seen = new Set(committee.linkedBills.map((bill) => bill.status))
    return BILL_STATUSES.filter((status) => seen.has(status) || status === billStatus)
  }, [committee.linkedBills, billStatus])

  const matchedBills = useMemo(() => {
    const needle = foldText(billQuery.trim())
    return committee.linkedBills.filter(
      (bill) =>
        (billStatus === 'all' || bill.status === billStatus) &&
        (!needle ||
          foldText(bill.title).includes(needle) ||
          matchesBillReference(bill.references ?? [bill.number], billQuery)),
    )
  }, [committee.linkedBills, billQuery, billStatus])

  const billFilterActive = billQuery.trim() !== '' || billStatus !== 'all'
  const visibleBills = showAllBills ? matchedBills : matchedBills.slice(0, BILLS_PREVIEW)
  const cappedByServer = committee.linkedBillsTotal > committee.linkedBills.length
  const hasUnassociatedRoster = committee.members.some((m) => !m.member?.fullName)
  const memberCount = committee.members.length
  const rankCount = rank.length
  const matchedCount = matchedBills.length
  const loadedCount = committee.linkedBills.length
  // The counts stay outside the noun, so the noun alone is the plural; the numbers are printed as before.
  const rosterMembersNoun = plural(rankCount, { one: 'membru', few: 'membri', other: 'de membri' })
  const loadedBillsNoun = plural(loadedCount, { one: 'proiect încărcat', few: 'proiecte încărcate', other: 'de proiecte încărcate' })
  const shown = visibleBills.length
  const total = formatCount(committee.linkedBillsTotal)
  const site = isSenate ? 'senat.ro' : 'cdep.ro'

  return (
    <div className="min-h-screen" style={{ backgroundColor: COMMITTEE_SURFACE }}>
      <nav
        className="py-3 text-sm text-white"
        style={{ backgroundColor: COMMITTEE_BREADCRUMB_BG }}
        aria-label={t`Ești aici`}
      >
        <div className={committeePageContainerClassName}>
          <ol className="flex flex-wrap items-center gap-1">
            <li>
              <Link to="/parlament" search={parliamentSiteKeys as never} activeOptions={PARLIAMENT_EXACT_PATH_ACTIVE} className="hover:underline">
                {t`Parlament`}
              </Link>
            </li>
            <li aria-hidden className="opacity-70">›</li>
            <li>
              <Link to="/parlament/comisii" search={parliamentSiteKeys as never} activeOptions={PARLIAMENT_EXACT_PATH_ACTIVE} className="hover:underline">
                {t`Comisii`}
              </Link>
            </li>
            <li aria-hidden className="opacity-70">›</li>
            <li className="min-w-0 truncate font-semibold" aria-current="page">
              {committee.name}
            </li>
          </ol>
        </div>
      </nav>

      <section className="py-8 text-white" style={{ backgroundColor: heroColor }}>
        <div className={committeePageContainerClassName}>
          <h1 tabIndex={-1} className="text-2xl font-bold leading-tight sm:text-3xl lg:text-[2rem] focus:outline-none">
            {committee.name}
          </h1>
          <p className="mt-3 text-base text-white/90">
            {[
              typeBadge ? i18n._(typeBadge) : (committee.committeeType ?? null),
              committeeChamberLabel(committee.chamber),
              legislature ? t`Legislatura ${legislature}` : null,
            ]
              .filter(Boolean)
              .join(' · ')}
          </p>

          {/* A Senate ZERO here is ambiguous — it can mean "no activity" or "we
              have not linked it yet" — so a zero is omitted rather than printed
              as a fact. A NON-zero is never ambiguous, so it is shown: suppressing
              per chamber (the old rule) hid real counts, because Senate
              committees do report bills and meetings. Camera prints both
              unconditionally — its zero is a far better-founded floor (70% of
              Camera committee documents carry a bill link, against 4% of the
              Senate's), not a different KIND of number. */}
          <div className="mt-6 flex flex-wrap gap-x-10 gap-y-4">
            {/* No list is not no members: the section below says so, and a zero here would deny it. */}
            {memberCount > 0 ? (
              <StatBlock
                value={formatCount(memberCount)}
                label={plural(memberCount, { one: 'membru', other: 'membri' })}
              />
            ) : null}
            {!isSenate || committee.linkedBillsTotal > 0 ? (
              <StatBlock
                value={formatCount(committee.linkedBillsTotal)}
                label={plural(committee.linkedBillsTotal, { one: 'proiect repartizat', other: 'proiecte repartizate' })}
              />
            ) : null}
            {!isSenate || committee.meetingsCount > 0 ? (
              <StatBlock
                value={formatCount(committee.meetingsCount)}
                label={plural(committee.meetingsCount, { one: 'ședință', other: 'ședințe' })}
              />
            ) : null}
          </div>
        </div>
      </section>

      <div className={cn(committeePageContainerClassName, 'space-y-10 py-8')}>
        {bureau.length > 0 ? (
          <section className="space-y-4">
            <h2 className={committeeSectionTitleClassName}>
              {/* „Conducere" alone is a public enterprise's "Governance". */}
              {t({ message: 'Conducere', context: 'committee bureau' })}
            </h2>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {bureau.map((membership) => (
                <BureauCard key={membership.membershipKey} membership={membership} />
              ))}
            </div>
          </section>
        ) : null}

        <section className="space-y-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className={committeeSectionTitleClassName}>{t`Componență`}</h2>
            {rankCount > 0 ? (
              <span className={committeeMutedTextClassName}>
                <Trans>
                  <span className="tabular-nums">{rankCount}</span> {rosterMembersNoun}, pe grupuri
                </Trans>
              </span>
            ) : null}
          </div>

          {committee.members.length === 0 ? (
            <CommitteeNotice>
              <Trans>
                Componența acestei comisii nu este publicată de sursă. Absența listei
                nu înseamnă o comisie fără membri.
              </Trans>
            </CommitteeNotice>
          ) : rosterGroups.length > 0 ? (
            <>
              {/* Collapsed by group: a 41-name roster in one column tells you
                  nothing about the balance of the committee, which is the first
                  thing a reader wants from it. */}
              <Accordion type="multiple" className={cn(committeeCardClassName, 'px-4')}>
                {rosterGroups.map(([groupName, members]) => (
                  <AccordionItem key={groupName} value={groupName} className="border-0">
                    <AccordionTrigger className="rounded-none px-0 py-3 text-base font-bold text-[#372554] hover:no-underline dark:text-[var(--pnrr-fg)]">
                      {/* Name and count are ONE flex item. As two, the trigger's
                          `justify-between` pushed each count to a position set
                          by its own group's name width, so the column of counts
                          landed ragged across 23px. The space is real text, not
                          a margin, because a flex container drops a
                          whitespace-only node and the accessible name read
                          "PSD(6)". */}
                      <span className="min-w-0 truncate">
                        {groupName} <span className="tabular-nums font-normal">({members.length})</span>
                      </span>
                    </AccordionTrigger>
                    <AccordionContent className="pb-4 pt-0">
                      <ul>
                        {members.map((membership) => (
                          <RosterRow key={membership.membershipKey} membership={membership} />
                        ))}
                      </ul>
                    </AccordionContent>
                  </AccordionItem>
                ))}
              </Accordion>
              {hasUnassociatedRoster ? (
                <p className={committeeMutedTextClassName}>
                  <Trans>Unele mandate nu sunt încă asociate unui profil.</Trans>
                </p>
              ) : null}
            </>
          ) : null}
        </section>

        {/* Render what the server SENT. This used to be `isSenate ? notice : …`,
            which threw away every Senate committee's bills unread — the notice
            fired on chamber alone, so a committee served with 24 linked bills and
            2 meetings still rendered "we don't have them yet". The empty state is
            a property of the payload, not of the chamber. */}
        {committee.linkedBills.length > 0 ? (
          <section className="space-y-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className={committeeSectionTitleClassName}>{t`Proiecte de lege`}</h2>
              {/* The count says WHICH set it counts. A filtered view reporting
                  "din 208" would be counting bills that are not on screen, and
                  the loaded set is itself capped below the total. */}
              <span className={committeeMutedTextClassName}>
                {billFilterActive ? (
                  <Trans>
                    <span className="tabular-nums">{matchedCount}</span>{' '}
                    din <span className="tabular-nums">{loadedCount}</span>{' '}
                    proiecte încărcate
                  </Trans>
                ) : (
                  <Trans>
                    afișate <span className="tabular-nums">{shown}</span> din{' '}
                    <span className="tabular-nums">{total}</span>
                  </Trans>
                )}
              </span>
            </div>

            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
              <div className="relative flex-1">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#505a5f]"
                  aria-hidden
                />
                <Input
                  type="search"
                  value={billQuery}
                  onChange={(event) => onBillQuery(event.target.value)}
                  placeholder={t`Caută după titlu sau număr…`}
                  aria-label={t`Caută un proiect după titlu sau număr`}
                  maxLength={COMMITTEE_WORDS_MAX}
                  className={cn(committeeControlClassName, 'w-full pl-9')}
                />
              </div>
              <select
                value={billStatus}
                onChange={(event) => onBillStatus(event.target.value)}
                className={cn(committeeControlClassName, 'px-3 text-sm font-semibold sm:w-56')}
                aria-label={t`Filtru stare a proiectului`}
              >
                <option value="all">{t`Toate stările`}</option>
                {statusOptions.map((status) => (
                  <option key={status} value={status}>
                    {i18n._(STATUS_WORD[status])}
                  </option>
                ))}
              </select>
            </div>

            {matchedBills.length === 0 ? (
              <div className={cn(committeeCardClassName, 'px-5 py-8')}>
                <p className="text-base font-bold">{t`Niciun proiect nu corespunde filtrelor`}</p>
                <p className={cn('mt-2', committeeMutedTextClassName)}>
                  <Trans>
                    Căutarea acoperă cele{' '}
                    <span className="tabular-nums">{loadedCount}</span>{' '}
                    {loadedBillsNoun} pentru această comisie.
                  </Trans>
                </p>
              </div>
            ) : (
              <ul className="space-y-3">
                {visibleBills.map((bill) => (
                  <li key={bill.billId}>
                    <LinkedBillRow bill={bill} />
                  </li>
                ))}
              </ul>
            )}
            {!showAllBills && matchedBills.length > BILLS_PREVIEW ? (
              <Button
                type="button"
                variant="outline"
                className="h-11 w-full rounded-none border-2 border-[#0b0c0c] text-base font-normal dark:border-[var(--pnrr-border)]"
                onClick={onShowAllBills}
              >
                {billFilterActive
                  ? t`Arată toate cele ${matchedCount} proiecte găsite`
                  : t`Arată toate cele ${matchedCount} proiecte încărcate`}
              </Button>
            ) : null}
            {/* OUR bound, said as ours. This used to read "Sursa returnează cel
                mult N" — blaming cdep.ro/senat.ro for a limit the API applies.
                Both numbers come from the payload, so state them plainly. */}
            {/* No "the rest are on the official page": the payload does not
                establish that. A Senate committee's sourceUrl is the shared
                committee INDEX — the same reason the provenance link below
                says "Lista comisiilor pe senat.ro" rather than naming the
                committee's own page. Say what was cut, not where to find it. */}
            {/* Under a filter the rows are not „the first N"; the line over them counts the loaded bills. */}
            {showAllBills && cappedByServer && !billFilterActive ? (
              <CommitteeNotice>
                <Trans>
                  Afișăm primele <span className="tabular-nums">{loadedCount}</span> proiecte din cele{' '}
                  <span className="tabular-nums">{total}</span> asociate acestei comisii.
                </Trans>
              </CommitteeNotice>
            ) : null}
          </section>
        ) : (
          // A NEUTRAL empty state, and only when the payload is actually empty.
          // The old copy fired on `isSenate` and asserted "sub 5% sunt legate de
          // un proiect de lege" — a measurement of the document-link path alone.
          // Committee referrals are now served from the step-links as well, so
          // that claim is both false and chamber-specific; the honest statement
          // is that we found none, not why the reader should have expected none.
          <CommitteeNotice>
            <Trans>
              Nu am găsit proiecte de lege asociate acestei comisii în datele sursă.
              Absența listei nu înseamnă o comisie fără activitate.
            </Trans>
          </CommitteeNotice>
        )}

        <CommitteeDocumentsSection committeeKey={committee.committeeKey} isSenate={isSenate} />

        {/* The meetings figure is suppressed for a Senate zero (see the hero),
            which would otherwise leave a committee showing bills but silently
            no meetings — the same absent-vs-zero ambiguity this page just
            removed for bills. Say which one it is. */}
        {isSenate && committee.meetingsCount === 0 ? (
          <CommitteeNotice>
            <Trans>Numărul de ședințe pentru această comisie nu este încă disponibil.</Trans>
          </CommitteeNotice>
        ) : null}

        {/* Provenance at the foot, where a citation belongs. */}
        <div
          className={committeeNoticeClassName}
          style={{
            backgroundColor: COMMITTEE_NOTICE_BG,
            borderLeftColor: PARLIAMENT_RESOURCE_PURPLE,
          }}
        >
          <p>
            <Trans>
              Sursă: {site}. Componența, rolurile și legăturile cu proiectele provin din pagina oficială a camerei.
            </Trans>
          </p>
          {isHttp(committee.sourceUrl) ? (
            <a
              href={committee.sourceUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-2 inline-flex items-center gap-1.5 font-semibold text-[#1d70b8] underline underline-offset-2"
            >
              {/* Senate committees all point at ONE index page, so promising
                  "the committee's page" would overstate where the link lands. */}
              {isSenate ? t`Lista comisiilor pe senat.ro` : t`Pagina oficială a comisiei`}
              <ExternalLink className="h-4 w-4 shrink-0" aria-hidden />
            </a>
          ) : null}
        </div>
      </div>
      <ParliamentToTopButton />
    </div>
  )
}
