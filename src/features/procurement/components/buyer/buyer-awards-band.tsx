import { Link } from '@tanstack/react-router'
import { plural, t } from '@lingui/core/macro'
import { Trans, useLingui } from '@lingui/react/macro'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { SignInToSeeMore } from '@/components/auth/sign-in-to-see-more'
import { useHoldLaterPage, usePagingGate } from '@/components/auth/use-paging-gate'
import { IndicatorToggle } from '@/components/landing-skin/indicator-toggle'
import { HubLoadError, HubPending, HubSectionHead } from '@/features/statistics/components/hub/hub-chrome'
import { isAuthRequired } from '@/lib/api/auth-required'
import { PROCUREMENT_BUYER_AWARD_MAX_PAGE, type ProcurementBuyerAwardOrder } from '@/schemas/procurement-buyer'
import { CaRecordsOffError, type BuyerContractAwardTotalsRequest } from '../../api/procurement-contract-award-api'
import { useBuyerContractAwards, useBuyerContractAwardTotals } from '../../hooks/use-procurement-contract-award'
import { caWindowOf, floorCut, type BuyerContractAwards, type CaRecordRow, type CaServedText, type CaSort } from '../../lib/contract-award-model'
import { beforeFloorText, caAmountText, caKindText, caTotalText, winnersUnnamedText } from '../../lib/contract-award-text'
import type { BuyerProfile } from '../../lib/buyer-model'
import { categoryOfCode } from '../../lib/home-categories'
import { contractsCount, countText, dayText } from '../../lib/home-format'
import { frameworksCount } from '../../lib/buyer-text'
import { periodYear } from '../../lib/profile-period'
import { periodText } from '../../lib/profile-period-text'
import { useLinkLanguage, type LinkLanguage } from '@/lib/hooks/use-link-language'
import { getUserLocale } from '@/lib/utils'
import { HomeBand } from '../home/home-chrome'
import { CaPartyName } from '../contract-award/contract-award-party'

/**
 * „Contractele atribuite" (PROC-KB0Z step 1): the buyer's contract awards in
 * the period, served from procurement v3 — how many, how many with a value,
 * how many under identity review — and one page of them, newest, oldest or
 * largest first. Read in the browser only (every answer is no-store at the
 * API), so the server render stays free of winner codes. The money is the
 * money build's, one figure per value kind and never added up (owner, 25
 * November 2026).
 */

const SORT_OF: Readonly<Record<ProcurementBuyerAwardOrder, CaSort>> = { noi: 'awardDayDesc', vechi: 'awardDayAsc', valoare: 'amountDesc' }

/** The deepest row a list reaches (the API's bound). */
const LIST_DEPTH = 10_000

/** Winners named on a row before „and N more winners" (not „firms": a withheld winner may be a person). */
const WINNERS_SHOWN = 3
/** The entity page's summary names two, in its narrower column. */
const COMPACT_WINNERS_SHOWN = 2

export function BuyerAwardsBand({
  profile,
  index,
  order,
  page,
  onOrder,
  onPage,
}: {
  readonly profile: BuyerProfile
  /** The band's number in a numbered page; none on the institution page. */
  readonly index?: string
  readonly order: ProcurementBuyerAwardOrder
  readonly page: number
  readonly onOrder: (order: ProcurementBuyerAwardOrder) => void
  readonly onPage: (page: number) => void
}) {
  const language = useLinkLanguage()
  // Asked as it is: the answer says the floor, and whether the period lies before it or is cut by it.
  const published = caWindowOf(profile.period)
  // A later page is a signed-in reader's (owner, 1 December 2026): until the browser knows one, the first page; the address keeps the page asked.
  const read = useHoldLaterPage(page > 1) ? 1 : page
  const query = useBuyerContractAwards({ cui: profile.identity.cui, from: published.from, to: published.to, sort: SORT_OF[order], page: read })
  // A failed read shows nothing of an earlier answer: no rows, no counts, no notes.
  const data = query.isError ? undefined : query.data
  const cut = data ? floorCut(published, data.floor) : null
  const period = periodText(profile.period)
  return (
    <HomeBand id="contracte" labelledBy="buyer-awards-title">
      <HubSectionHead
        titleId="buyer-awards-title"
        index={index}
        title={<Trans>Contractele atribuite</Trans>}
        lede={data && cut !== 'before' ? awardsLede(data, period, profile.frameworks !== 0, headCounts(profile, data.recordCount)) : null}
        aside={
          cut !== 'before' ? (
            <IndicatorToggle
              label={t`Ordine`}
              options={[
                { key: 'noi', label: t`Cele mai noi` },
                { key: 'vechi', label: t`Cele mai vechi` },
                { key: 'valoare', label: t`Cele mai mari` },
              ]}
              value={order}
              onChange={onOrder}
            />
          ) : undefined
        }
      />
      <div className="mt-8" data-reveal>
        {query.error instanceof CaRecordsOffError ? (
          <p className="border-y py-4 text-sm text-muted-foreground">
            <Trans>Contractele atribuite nu sunt disponibile acum.</Trans>
          </p>
        ) : isAuthRequired(query.error) ? (
          <PageRefused error={query.error} onFirst={() => onPage(1)} />
        ) : query.isError ? (
          // A failed read wins over rows kept from before it.
          <HubLoadError onRetry={() => void query.refetch()} />
        ) : !data ? (
          <HubPending rows={6} />
        ) : cut === 'before' ? (
          <p className="border-y py-4 text-sm text-muted-foreground">{beforeFloorText(data.floor)}</p>
        ) : (
          <div>
            {/* The window's money, whatever page of the list is shown. */}
            {/* The money over the list's own days: from the list's floor, should the money build's lie earlier. */}
            <AwardsTotals request={{ cui: profile.identity.cui, from: published.from < data.floor ? data.floor : published.from, to: published.to }} />
            {data.total === 0 && data.page === 1 ? (
              <p className="border-y py-4 text-sm text-muted-foreground">
                <Trans>Niciun contract atribuit în {period}.</Trans>
              </p>
            ) : data.rows.length === 0 ? (
              <p className="border-y py-4 text-sm text-muted-foreground">
                <Trans>Pagina aceasta nu are contracte.</Trans>{' '}
                <button type="button" onClick={() => onPage(1)} className="font-medium text-foreground underline underline-offset-4">
                  <Trans>Înapoi la prima pagină</Trans>
                </button>
              </p>
            ) : (
              <ol className="border-b">
                {data.rows.map((row) => (
                  <AwardRow key={row.recordId} row={row} year={periodYear(profile.period) ?? undefined} language={language} />
                ))}
              </ol>
            )}
            {/* A page past the list's end offers the first page instead. */}
            {data.rows.length > 0 ? <Pager data={data} onPage={onPage} /> : null}
          </div>
        )}
        <AwardsNotes data={cut === 'before' ? undefined : data} clipped={cut === 'clipped'} />
      </div>
    </HomeBand>
  )
}

/**
 * „124 de contracte atribuite în 2024, 118 cu valoare publicată; 3 în verificare, cu valoarea în afara totalurilor."
 * The list holds the framework agreements among its records: said (`withFrameworks`) unless the profile counted none, so
 * its count reads as the head's contracts and framework agreements together, not as another count of contracts — also
 * when the framework count is unknown (its read refused, or not sent while the transport holds legacy reads off).
 */
/**
 * The page's head counts the analysis's contract awards and framework agreements; this list is a read of its own, and the
 * two can part (a record one build holds and the other does not yet). When the list's count is not the head's two
 * together, the lede says what the head counts, so neither reads as the other's: never a figure of the page's own making.
 */
function headCounts(profile: BuyerProfile, listed: number): string | null {
  const awards = profile.awards.count
  const frameworks = profile.frameworks
  if (awards === null || frameworks === null || awards + frameworks === listed) return null
  const awarded = contractsCount(awards)
  if (frameworks === 0) return t`Sus, analiza numără ${awarded} în aceeași perioadă; lista e o citire separată.`
  const signed = frameworksCount(frameworks)
  return t`Sus, analiza numără ${awarded} și ${signed} în aceeași perioadă; lista e o citire separată.`
}

function awardsLede(data: Pick<BuyerContractAwards, 'recordCount' | 'valuedCount' | 'identityReviewCount'>, period: string, withFrameworks = false, apart: string | null = null): string {
  const parts = [
    plural(data.recordCount, {
      one: `# contract atribuit în ${period}`,
      few: `# contracte atribuite în ${period}`,
      other: `# de contracte atribuite în ${period}`,
    }),
  ]
  if (withFrameworks && data.recordCount > 0) parts.push(t`acordurile-cadru incluse`)
  if (data.recordCount > 0) {
    const valued = countText(data.valuedCount)
    parts.push(t`${valued} cu valoare publicată`)
  }
  const head = parts.join(', ')
  // Counted among the records; only their value stays out of any total (the API's `additive`).
  const review = countText(data.identityReviewCount)
  const sentence = data.identityReviewCount === 0 ? `${head}.` : `${head}; ${t`${review} în verificare, cu valoarea în afara totalurilor`}.`
  return apart ? `${sentence} ${apart}` : sentence
}

/**
 * One contract award: its title opening the contract's page, its winners as served (`CaPartyName`), its money and
 * day. `compact` fits it into a narrower column (the entity page's summary): the title clamped to two lines, a
 * two-column grid instead of eight and four of twelve.
 */
export function AwardRow({
  row,
  year,
  language,
  compact = false,
}: {
  readonly row: CaRecordRow
  readonly year: number | undefined
  readonly language?: LinkLanguage
  readonly compact?: boolean
}) {
  const { i18n } = useLingui()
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

function AwardsNotes({ data, clipped }: { readonly data: BuyerContractAwards | undefined; readonly clipped: boolean }) {
  const notes: string[] = []
  if (data?.winnersUnnamed) notes.push(winnersUnnamedText())
  if (clipped && data) notes.push(beforeFloorText(data.floor))
  if (data && data.depthLimited) notes.push(t`Lista ajunge până la al 10.000-lea contract: alege un an ca s-o restrângi.`)
  if (data && data.undatedCount > 0) {
    notes.push(
      plural(data.undatedCount, {
        one: 'Încă un contract al instituției nu are dată de atribuire, așa că nu apare în nicio perioadă.',
        few: 'Încă # contracte ale instituției nu au dată de atribuire, așa că nu apar în nicio perioadă.',
        other: 'Încă # de contracte ale instituției nu au dată de atribuire, așa că nu apar în nicio perioadă.',
      }),
    )
  }
  notes.push(t`Valoarea e a întregului contract, atribuită, nu plătită; la un acord-cadru, cea maximă.`)
  return <p className="mt-4 max-w-[70ch] text-xs leading-relaxed text-muted-foreground">{notes.join(' ')}</p>
}

/**
 * The buyer's contract-award money in the window: awarded, price changes and
 * framework ceilings, each with the API's own label, side by side and never
 * added up. A failure here leaves the counts and the list as they are.
 */
function AwardsTotals({ request }: { readonly request: BuyerContractAwardTotalsRequest }) {
  const query = useBuyerContractAwardTotals(request)
  // In the page's language, as the label table serves it.
  const served = (text: CaServedText) => (getUserLocale() === 'en' ? text.en : text.ro)
  if (query.isPending) return <HubPending rows={1} className="mb-6" />
  if (query.isError || query.data.figures.length === 0) {
    return (
      <p className="mb-6 text-sm text-muted-foreground">
        <Trans>Sumele în lei nu sunt disponibile acum.</Trans>
      </p>
    )
  }
  // No record of any kind in the window: the money has nothing to say beside „none".
  if (query.data.figures.every((figure) => figure.recordCount === 0 && figure.sumLei === 0)) return null
  return (
    <div className="mb-6">
      <dl className="grid grid-cols-1 gap-4 border-y py-4 sm:grid-cols-3">
        {query.data.figures.map((figure) => (
          <div key={figure.valueKind}>
            <dt className="text-xs text-muted-foreground">{served(figure.label)}</dt>
            <dd className="mt-1 font-semibold tabular-nums text-foreground">{caTotalText(figure.sumLei, figure.valueKind === 'modification_change')}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-2 max-w-[70ch] text-xs leading-relaxed text-muted-foreground">
        <Trans>Cele trei valori nu se adună între ele: plafonul unui acord-cadru este o valoare maximă, nu o sumă atribuită.</Trans> {served(query.data.explanation)}
      </p>
    </div>
  )
}
