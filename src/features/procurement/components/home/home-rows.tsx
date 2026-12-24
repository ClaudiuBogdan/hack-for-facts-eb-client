import type { ReactNode } from 'react'
import { LEGACY_RECORD_PAGES_HIDDEN } from '../../lib/legacy-pages'
import { Link } from '@tanstack/react-router'
import { t } from '@lingui/core/macro'
import { useLingui } from '@lingui/react/macro'
import { MonoLabel } from '@/components/landing-skin/mono-label'
import type { LinkLanguage } from '@/lib/hooks/use-link-language'
import { cn } from '@/lib/utils'
import type { CategoryFigure } from '../../lib/home-categories'
import { countText, dayText, firmsCount, moneyText, percentText, unitCount } from '../../lib/home-format'
import type { HomeGrain, RankedRow, Ranking, RecentRecord } from '../../lib/home-model'
import { Bone } from './home-chrome'
import { caPartyLabel } from '../../lib/contract-award-model'
import type { HomeAward } from '../../lib/home-awards'
import { caReservedSupplierBucket, isLinkedSupplierBucket, isShownSupplierBucket, supplierBucketName } from '../../lib/withheld-party'

/**
 * The front door's rows. A row keeps its name on the left with what it
 * counts under it, and the ranked figure alone on the right, so a name does
 * not truncate on a phone. The bar follows what the server actually ranked
 * by; a row is a link only when it opens exactly what it counts.
 */

const LIST = 'divide-y divide-border/70 border-y border-border/70'
const ROW = 'group grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-4 px-1'
const ROW_LINK = 'transition-colors hover:bg-muted/40 focus-visible:bg-muted/40'

const fractionOf = (value: number | null, top: number) => (value === null ? null : value / top)

/** A share of the top row; none when the row's measure is unknown. */
function Bar({ fraction }: { readonly fraction: number | null }) {
  if (fraction === null) return null
  return (
    <span className="mt-1 block h-1 bg-muted" aria-hidden="true">
      <span
        className="block h-1 bg-primary/70 transition-colors group-hover:bg-primary"
        style={{ width: `${Math.min(Math.max(fraction * 100, 0.8), 100).toFixed(1)}%` }}
      />
    </span>
  )
}

/** The rows a party ranking shows unless told otherwise. */
export const PARTY_ROWS = 10

/**
 * A row's quiet line: plain text on the hubs (`plain`, owner's polish, 28 November 2026), mono capitals on the
 * detail pages until they take the same polish.
 */
function RowCaption({ plain, className, children }: { readonly plain: boolean; readonly className?: string; readonly children: ReactNode }) {
  return plain ? <span className={cn('text-xs', className)}>{children}</span> : <MonoLabel className={className}>{children}</MonoLabel>
}

/** A party ranking: the value by money where the server ranked by it, the count where it did not. */
export function PartyRows({
  ranking,
  grain,
  kind,
  year,
  limit = PARTY_ROWS,
  dense = false,
  plain = false,
  className,
}: {
  readonly ranking: Ranking
  readonly grain: HomeGrain
  readonly kind: 'authority' | 'supplier'
  /** The year the ranking counts: the party's page opens on it; null for the last twelve months, the pages' default. */
  readonly year: number | null
  readonly limit?: number
  readonly dense?: boolean
  /** Its quiet lines in plain text, as the hubs set them. */
  readonly plain?: boolean
  readonly className?: string
}) {
  // A contract award's reserved groups (`withheld`, `joint`) are never cut by the limit: shown, at their own rank (owner, 28 November 2026).
  const reserved = (row: RankedRow) => kind === 'supplier' && grain === 'contract' && caReservedSupplierBucket({ key: row.key, displayKind: row.displayKind }) !== null
  const listed = ranking.rows.flatMap((row, rank) => (rank < limit || reserved(row) ? [{ row, rank }] : []))
  const measure = (row: RankedRow) => (ranking.rankedBy === 'value' ? row.value : row.count)
  const top = Math.max(...listed.map(({ row }) => measure(row) ?? 0), 1)
  return (
    <ol className={cn(LIST, className)}>
      {listed.map(({ row, rank: index }) => {
        // D6, on both grains: a supplier the API withholds — a group, or one — is never named or linked; a contract award's
        // reserved groups (`withheld`, `joint`) are plain rows said by what they hold (owner, 28 November 2026).
        const bucket = { key: row.key, displayKind: row.displayKind, displayName: row.displayName }
        const withheld = kind === 'supplier' && !isShownSupplierBucket(grain, bucket)
        const label = withheld ? supplierBucketName(grain, bucket) : row.label
        // Root, 24 November 2026 (PROC-KR9T): a masked or code-only supplier is shown, never linked — its pages name a sole trader in full.
        const unlinked = kind === 'supplier' && !isLinkedSupplierBucket(grain, bucket)
        const body = (
          <>
            <span className="grid min-w-0 grid-cols-[1.75rem_minmax(0,1fr)] gap-x-2">
              {/* A reserved group ranks no firm: no number. */}
              <MonoLabel className="pt-0.5 tabular-nums text-muted-foreground">{reserved(row) ? '' : String(index + 1).padStart(2, '0')}</MonoLabel>
              <span className="min-w-0">
                <span className="block truncate text-sm text-foreground">{label}</span>
                <Bar fraction={fractionOf(measure(row), top)} />
                <RowCaption plain={plain} className="mt-1 block truncate tabular-nums text-muted-foreground">
                  {ranking.rankedBy === 'value' ? unitCount(grain, row.count) : row.share !== null ? percentText(row.share) : ''}
                </RowCaption>
              </span>
            </span>
            <span className="whitespace-nowrap text-right text-sm font-semibold tabular-nums text-foreground">
              {ranking.rankedBy === 'value' ? (row.value === null ? '—' : moneyText(row.value)) : countText(row.count)}
            </span>
          </>
        )
        const className = cn(ROW, ROW_LINK, dense ? 'py-2' : 'py-2.5')
        return (
          <li key={row.key}>
            {unlinked ? (
              <div className={cn(ROW, dense ? 'py-2' : 'py-2.5')}>{body}</div>
            ) : kind === 'authority' ? (
              // No preload on hover or focus (PROC-KB0Z): the profile's loader still sends legacy reads the API refuses, and a
              // reader who only passes over the list should not send them. Back on once the profiles read procurement v3 only.
              <Link to="/procurement/institutions/$cui" params={{ cui: row.key }} search={year === null ? {} : { year }} preload={false} className={className}>
                {body}
              </Link>
            ) : (
              <Link to="/procurement/suppliers/$cui" params={{ cui: row.key }} search={year === null ? {} : { year }} preload={false} className={className}>
                {body}
              </Link>
            )}
          </li>
        )
      })}
    </ol>
  )
}

/**
 * Rows not read yet, in the shape of the rows that replace them: the same
 * lines at the same sizes, so the list keeps its height when they land. A
 * ranking's places are known before its names, so they show.
 */
export function PendingRows({
  shape,
  rows,
  dense = false,
  plain = false,
  className,
}: {
  readonly shape: 'party' | 'category' | 'record'
  readonly rows: number
  readonly dense?: boolean
  /** The quiet lines' places at the size the hubs' plain text takes. */
  readonly plain?: boolean
  readonly className?: string
}) {
  return (
    <ol className={cn(LIST, className)} aria-hidden="true">
      {Array.from({ length: rows }, (_, index) => (
        <li key={index} className={cn(ROW, shape === 'record' ? 'py-3' : dense ? 'py-2' : 'py-2.5')}>
          {shape === 'party' ? (
            <span className="grid min-w-0 grid-cols-[1.75rem_minmax(0,1fr)] gap-x-2">
              <MonoLabel className="pt-0.5 tabular-nums text-muted-foreground/60">{String(index + 1).padStart(2, '0')}</MonoLabel>
              <span className="min-w-0">
                <span className="block text-sm">
                  <Bone className={index % 2 === 0 ? 'w-4/5' : 'w-3/5'} />
                </span>
                <span className="mt-1 block h-1 bg-muted" />
                <RowCaption plain={plain} className="mt-1 block">
                  <Bone className="w-32" />
                </RowCaption>
              </span>
            </span>
          ) : shape === 'category' ? (
            <span className="min-w-0">
              <span className="block text-sm leading-snug">
                <Bone className={index % 2 === 0 ? 'w-3/4' : 'w-1/2'} />
              </span>
              <span className="mt-1 block h-1 bg-muted" />
              <RowCaption plain={plain} className="mt-1 block">
                <Bone className="w-36" />
              </RowCaption>
            </span>
          ) : (
            <span className="min-w-0">
              {/* A published title takes two lines below a wide screen; on it, one in four still does. */}
              <span className="block text-sm font-medium leading-snug">
                <Bone className="w-11/12" />
                <Bone className={cn('w-1/2', index % 4 !== 0 && 'lg:hidden')} />
              </span>
              <span className="mt-1 block text-xs">
                <Bone className="w-2/3" />
              </span>
              <span className="mt-0.5 block text-xs">
                <Bone className="w-1/2" />
              </span>
            </span>
          )}
          <span className="text-right text-sm">
            <Bone className="w-20" />
            {shape === 'record' ? (
              <RowCaption plain={plain} className="block">
                <Bone className="w-14" />
              </RowCaption>
            ) : null}
          </span>
        </li>
      ))}
    </ol>
  )
}

/**
 * The reader's categories. Not links: a category gathers several CPV codes,
 * and the explorer filters by one, so any list it opened would count a
 * different population than the row. `byCount` ranks and measures them by
 * their records, for a population whose money is not added up (a supplier's
 * contract awards: PROC-KB0Z step 1).
 */
export function CategoryRows({
  rows,
  grain,
  byCount = false,
  total,
  plain = false,
  className,
}: {
  readonly rows: readonly CategoryFigure[]
  readonly grain: HomeGrain
  readonly byCount?: boolean
  /** By count: the records the shares are of — every one read, whatever rows are shown, so a share reads the same collapsed or expanded. */
  readonly total?: number
  readonly plain?: boolean
  readonly className?: string
}) {
  const { i18n } = useLingui()
  const top = Math.max(...rows.map((row) => (byCount ? row.count : (row.value ?? 0))), 1)
  const records = total ?? rows.reduce((sum, row) => sum + row.count, 0)
  return (
    <ol className={cn(LIST, className)}>
      {rows.map((row) => {
        const share = byCount ? (records > 0 ? row.count / records : null) : row.share
        return (
          <li key={row.category.key} className={cn(ROW, 'py-2.5')}>
            <span className="min-w-0">
              <span className="block text-sm leading-snug text-foreground">{i18n._(row.category.label)}</span>
              <Bar fraction={byCount ? row.count / top : fractionOf(row.value, top)} />
              <RowCaption plain={plain} className="mt-1 block tabular-nums text-muted-foreground">
                {share !== null ? `${percentText(share)}${byCount ? '' : ' · '}` : ''}
                {byCount ? '' : unitCount(grain, row.count)}
              </RowCaption>
            </span>
            {/* No published money is unknown, never 0 lei. */}
            <span className="whitespace-nowrap text-right text-sm font-semibold tabular-nums text-foreground">
              {byCount ? unitCount(grain, row.count) : row.value !== null ? moneyText(row.value) : '—'}
            </span>
          </li>
        )
      })}
    </ol>
  )
}

function RecordLink({ record, language, className, children }: { readonly record: RecentRecord; readonly language: LinkLanguage; readonly className: string; readonly children: ReactNode }) {
  // PROC-001: a contract's page is hidden for now (`legacy-pages.ts`); its row stays, unlinked.
  if (record.grain === 'contract' && LEGACY_RECORD_PAGES_HIDDEN) return <div className={className}>{children}</div>
  return record.grain === 'contract' ? (
    <Link to="/procurement/contracts/$id" params={{ id: record.id }} className={className}>
      {children}
    </Link>
  ) : (
    <Link to="/procurement/direct-acquisitions/$id" params={{ id: record.id }} search={language} className={className}>
      {children}
    </Link>
  )
}

/**
 * Records one per row, the whole row the record's link. `lead` picks what
 * the row leads with: the winners (who gets the money) or the title (what
 * was bought). The value is the one SEAP published for the record.
 */
export function RecordRows({
  records,
  lead,
  fallbackTitle,
  showBuyer = true,
  plain = false,
  language,
  className,
}: {
  readonly records: readonly RecentRecord[]
  readonly lead: 'winners' | 'title'
  /** What a record with no title is called: its category, when the caller knows it. */
  readonly fallbackTitle?: (record: RecentRecord) => string | null
  /** Off on a buyer's own page, where every row would name it. */
  readonly showBuyer?: boolean
  readonly plain?: boolean
  /** The page's language, for the direct purchases' links. */
  readonly language?: LinkLanguage
  readonly className?: string
}) {
  return (
    <ol className={cn(LIST, className)}>
      {records.map((record) => {
        // D6: a supplier the API does not name is said as what it is.
        const winners = record.winners.map((winner) => (winner.withheld ? t`Persoană fizică` : winner.name)).join(' · ')
        const title = record.title ?? fallbackTitle?.(record) ?? t`Fără titlu publicat`
        return (
          <li key={`${record.grain}:${record.id}`}>
            <RecordLink record={record} language={language} className={cn(ROW, ROW_LINK, 'py-3')}>
              <span className="min-w-0">
                <span className="line-clamp-2 text-sm font-medium leading-snug text-foreground group-hover:underline group-hover:underline-offset-4">
                  {lead === 'winners' ? winners : title}
                </span>
                <span className="mt-1 block truncate text-xs text-muted-foreground">
                  {lead === 'winners' ? title : winners}
                </span>
                {showBuyer ? (
                  <span className="mt-0.5 block truncate text-xs text-muted-foreground">
                    <span className="sr-only">{t`Cumpărător:`} </span>
                    {record.buyer.name}
                  </span>
                ) : null}
              </span>
              <span className="text-right">
                <span className="block whitespace-nowrap text-sm font-semibold tabular-nums text-foreground">{moneyText(record.value)}</span>
                <RowCaption plain={plain} className="block whitespace-nowrap text-muted-foreground">
                  {record.winners.length > 1 ? firmsCount(record.winners.length) : record.date ? dayText(record.date) : ''}
                </RowCaption>
              </span>
            </RecordLink>
          </li>
        )
      })}
    </ol>
  )
}

/**
 * Contract awards one per row, the whole row the award's page where the API
 * has its details: the title, then the winners (an association said as one,
 * every member named as the award's page names it), then the buyer; the
 * value on the right — the whole contract's, as SEAP published it — and the
 * award day under it.
 */
export function AwardRows({ awards, plain = false, className }: { readonly awards: readonly HomeAward[]; readonly plain?: boolean; readonly className?: string }) {
  return (
    <ol className={cn(LIST, className)}>
      {awards.map((award) => {
        const winners = award.winners?.map((winner) => caPartyLabel(winner)).join(' · ') ?? null
        const body = (
          <>
            <span className="min-w-0">
              {award.detailsPending ? (
                // Counted by the figures, its published record not in this release (the analytics list's words).
                <span className="block text-sm italic leading-snug text-muted-foreground">{t`Detaliile nu sunt disponibile acum`}</span>
              ) : (
                <span className="line-clamp-2 text-sm font-medium leading-snug text-foreground group-hover:underline group-hover:underline-offset-4">
                  {award.title ?? t`Fără titlu publicat`}
                </span>
              )}
              {winners ? (
                <span className="mt-1 block truncate text-xs text-muted-foreground">
                  {award.joint ? <span className="text-foreground/80">{t`În asociere:`} </span> : <span className="sr-only">{t`Câștigător:`} </span>}
                  {winners}
                </span>
              ) : null}
              {award.buyer ? (
                <span className="mt-0.5 block truncate text-xs text-muted-foreground">
                  <span className="sr-only">{t`Cumpărător:`} </span>
                  {caPartyLabel(award.buyer, 'buyer')}
                </span>
              ) : null}
            </span>
            <span className="text-right">
              {/* No published value (the API withholds it, or has none): no amount, never 0 lei. */}
              {award.value !== null ? <span className="block whitespace-nowrap text-sm font-semibold tabular-nums text-foreground">{moneyText(award.value)}</span> : null}
              <RowCaption plain={plain} className="block whitespace-nowrap text-muted-foreground">
                {award.date ? dayText(award.date) : ''}
              </RowCaption>
            </span>
          </>
        )
        return (
          <li key={award.id}>
            {award.linked ? (
              <Link to="/procurement/contract-awards/$id" params={{ id: award.id }} className={cn(ROW, ROW_LINK, 'py-3')}>
                {body}
              </Link>
            ) : (
              <div className={cn(ROW, 'py-3')}>{body}</div>
            )}
          </li>
        )
      })}
    </ol>
  )
}
