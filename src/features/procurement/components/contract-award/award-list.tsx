import { Link } from '@tanstack/react-router'
import { plural, t } from '@lingui/core/macro'
import { Trans, useLingui } from '@lingui/react/macro'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { SignInToSeeMore } from '@/components/auth/sign-in-to-see-more'
import { usePagingGate } from '@/components/auth/use-paging-gate'
import { PROCUREMENT_BUYER_AWARD_MAX_PAGE } from '@/schemas/procurement-buyer'
import type { BuyerContractAwards, CaRecordRow } from '../../lib/contract-award-model'
import { caAmountText, caKindText } from '../../lib/contract-award-text'
import { categoryOfCode } from '../../lib/home-categories'
import { countText, dayText } from '../../lib/home-format'
import { useLinkLanguage } from '@/lib/hooks/use-link-language'
import { CaPartyName } from './contract-award-party'

/** A list of contract awards, one a row, and its pages: the winner's list and the entity page's summary. */

/** The deepest row a list reaches (the API's bound). */
const LIST_DEPTH = 10_000

/** Winners named on a row before „and N more winners" (not „firms": a withheld winner may be a person). */
const WINNERS_SHOWN = 3
/** The entity page's summary names two, in its narrower column. */
const COMPACT_WINNERS_SHOWN = 2

/**
 * One contract award: its title opening the contract's page, its winners as served (`CaPartyName`), its money and
 * day. `compact` fits it into a narrower column (the entity page's summary): the title clamped to two lines, a
 * two-column grid instead of eight and four of twelve.
 */
export function AwardRow({
  row,
  year,
  compact = false,
}: {
  readonly row: CaRecordRow
  readonly year: number | undefined
  readonly compact?: boolean
}) {
  const { i18n } = useLingui()
  const language = useLinkLanguage()
  const title = row.title ?? (row.cpvCode ? i18n._(categoryOfCode(row.cpvCode).label) : t`Contract atribuit`)
  const shown = compact ? COMPACT_WINNERS_SHOWN : WINNERS_SHOWN
  const more = row.winners.length - shown
  const link = 'font-medium text-foreground underline decoration-border underline-offset-4 transition-colors hover:decoration-foreground'
  return (
    <li className={compact ? 'grid grid-cols-1 gap-1 py-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:gap-6' : 'grid grid-cols-1 gap-1 border-t py-4 sm:grid-cols-12 sm:gap-6'}>
      <div className={compact ? 'min-w-0' : 'min-w-0 sm:col-span-8'}>
        <Link
          to="/procurement/contract-awards/$id"
          params={{ id: row.recordId }}
          search={language}
          className={compact ? `line-clamp-2 text-sm ${link}` : link}
        >
          {title}
        </Link>
        <p className={compact ? 'mt-1 text-xs text-muted-foreground' : 'mt-1 text-sm text-muted-foreground'}>
          {row.winners.length === 0 ? (
            t`Niciun câștigător publicat`
          ) : (
            <>
              {row.winners.slice(0, shown).map((winner, index) => (
                <span key={`${winner.order ?? 'x'}-${index}`}>
                  {index > 0 ? ', ' : null}
                  <CaPartyName shown={winner.shown} role="winner" disclosed={winner.disclosed} year={year} language={language} />
                </span>
              ))}
              {more > 0 ? <> {plural(more, { one: 'și încă un câștigător', few: 'și încă # câștigători', other: 'și încă # de câștigători' })}</> : null}
            </>
          )}
        </p>
      </div>
      <div className={compact ? 'text-sm sm:text-right' : 'text-sm sm:col-span-4 sm:text-right'}>
        <p className="font-semibold tabular-nums text-foreground">{caAmountText(row, false)}</p>
        <p className="mt-0.5 text-xs text-muted-foreground">
          {[row.awardDay ? `${dayText(row.awardDay)} ${row.awardDay.slice(0, 4)}` : null, row.contractKind === 'ordinary' ? null : caKindText(row.contractKind), row.ceiling ? t`valoare maximă` : null, row.underReview ? t`în verificare` : null]
            .filter((part): part is string => part !== null)
            .join(' · ')}
        </p>
      </div>
    </li>
  )
}

/**
 * Said from the answer shown: while another page is on its way, the rows kept are labelled as theirs. Past the first
 * page, a reader not signed in gets the way to sign in in place of the page buttons (owner, 1 December 2026); nothing
 * moves on while the browser does not know the reader yet.
 */
export function Pager({ data, onPage }: { readonly data: Pick<BuyerContractAwards, 'page' | 'pageSize' | 'total' | 'hasMore'>; readonly onPage: (page: number) => void }) {
  const page = data.page
  const pages = Math.min(Math.ceil(Math.min(data.total, LIST_DEPTH) / data.pageSize), PROCUREMENT_BUYER_AWARD_MAX_PAGE)
  const gate = usePagingGate({ hasMore: data.hasMore && page < pages })
  if (pages <= 1 && page === 1) return null
  const button = 'inline-flex min-h-11 items-center gap-1 text-sm font-medium text-foreground underline-offset-4 hover:underline disabled:pointer-events-none disabled:opacity-40 sm:min-h-0'
  const gated = gate === 'sign-in' || gate === 'renew'
  return (
    <nav className="mt-4 flex flex-wrap items-center justify-between gap-4" aria-label={t`Paginile contractelor`}>
      {gated ? null : (
        <button type="button" className={button} disabled={page <= 1} onClick={() => onPage(page - 1)}>
          <ChevronLeft className="size-4" aria-hidden="true" />
          <Trans>Înapoi</Trans>
        </button>
      )}
      <p className="text-sm text-muted-foreground tabular-nums">
        <Trans>
          Pagina {countText(page)} din {countText(Math.max(pages, 1))}
        </Trans>
      </p>
      {gate === 'sign-in' || gate === 'renew' ? (
        <SignInToSeeMore state={gate} />
      ) : (
        <button type="button" className={button} disabled={!data.hasMore || page >= pages || gate === 'pending'} onClick={() => onPage(page + 1)}>
          <Trans>Înainte</Trans>
          <ChevronRight className="size-4" aria-hidden="true" />
        </button>
      )}
    </nav>
  )
}

/** A later page the API refused (a session it no longer accepts): the way to sign in, and back to the first page — never a retry. */
export function PageRefused({ error, onFirst }: { readonly error: unknown; readonly onFirst: () => void }) {
  const gate = usePagingGate({ hasMore: true, error })
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-y py-4 text-sm text-muted-foreground">
      <SignInToSeeMore state={gate === 'renew' ? 'renew' : 'sign-in'} />
      <button type="button" onClick={onFirst} className="font-medium text-foreground underline underline-offset-4">
        <Trans>Înapoi la prima pagină</Trans>
      </button>
    </div>
  )
}
