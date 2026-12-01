import { useState } from 'react'
import { Link } from '@tanstack/react-router'
import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { ArrowUpRight } from 'lucide-react'
import { MarkTip, TipLines } from '../profile/mark-tip'
import { PartyYearsMatrix } from '../profile/party-years-matrix'
import { contractsCount, countText, directPurchasesCount, institutionsCount, moneyText, percentText } from '../../lib/home-format'
import { DIRECT_COMPARABLE_FROM } from '../../lib/home-model'
import { periodLinkSearch, periodYear } from '../../lib/profile-period'
import { periodText } from '../../lib/profile-period-text'
import { clientName, contractClients, type ClientRanking, type SupplierView } from '../../lib/supplier-model'
import { clientsLede, noRowsText, steadyLede } from '../../lib/supplier-text'
import { cn } from '@/lib/utils'
import { linkCodeOf, analyticsLinkOf } from '../../lib/supplier-links'
import { AnalyticsLink, Band, CAPTION_CLASS, EMPTY_CLASS, FillRows, QUIET_LINK_CLASS, QUIET_NOTE_CLASS, ShareStrip, type StripSegment } from './supplier-parts'

/**
 * „Cine cumpără de la firmă": how the direct-purchase money splits between
 * institutions (one strip: the largest five, then the rest), the institutions
 * ranked with what the firm is to each of them, how many buy year by year,
 * and who keeps coming back.
 */

const STRIP_CLIENTS = 5
/** Rows a ranking opens with; the rest of what was read is a tap away. */
const CLIENTS_SHOWN = 5
const CLIENTS_ALL = 10

function stripOf(view: SupplierView): readonly StripSegment[] {
  if (view.directClients.rankedBy !== 'value') return []
  const top = view.directClients.rows.filter((row) => row.share !== null && row.share > 0).slice(0, STRIP_CLIENTS)
  const listed = top.reduce((sum, row) => sum + (row.share ?? 0), 0)
  const rest = Math.max(0, 1 - listed)
  return [
    ...top.map((row) => ({ key: row.cui, label: clientName(view, row.cui), fraction: row.share ?? 0, figure: percentText(row.share ?? 0, (row.share ?? 0) < 0.1 ? 1 : 0) })),
    ...(rest > 0.001 ? [{ key: 'rest', label: t`Restul instituțiilor`, fraction: rest, figure: percentText(rest, 0), rest: true }] : []),
  ]
}

export function SupplierClientsBand({ view }: { readonly view: SupplierView }) {
  const [all, setAll] = useState(false)
  const contracts = contractClients(view)
  const limit = all ? CLIENTS_ALL : CLIENTS_SHOWN
  const more = Math.max(view.directClients.rows.length, contracts.rows.length) > CLIENTS_SHOWN
  const hasDirect = view.directClients.rows.length > 0
  const hasContracts = contracts.rows.length > 0
  const strip = stripOf(view)
  const matrix = view.clientYears.filter((row) => row.total > 0)
  // The series names only the years with a purchase: a year between them had none, and is drawn as none.
  const counted = new Map((view.buyersByYear ?? []).map((point) => [point.year, point.count]))
  const firstBuyerYear = Math.max(DIRECT_COMPARABLE_FROM, Math.min(...counted.keys()))
  const lastBuyerYear = view.partYear ?? view.latest
  const buyers =
    counted.size > 0
      ? Array.from({ length: Math.max(0, lastBuyerYear - firstBuyerYear + 1) }, (_, index) => ({ year: firstBuyerYear + index, count: counted.get(firstBuyerYear + index) ?? 0 }))
      : []
  const period = periodText(view.period)
  const steady = steadyLede(view, matrix)
  return (
    <Band
      id="clienti"
      title={<Trans>Cine cumpără de la firmă</Trans>}
      lede={clientsLede(view)}
      analysis={
        hasDirect
          ? {
              search: analyticsLinkOf({ tip: 'directe', furnizor: linkCodeOf(view), period: view.period, dupa: 'institutie' }),
              hint: t`instituțiile care au cumpărat direct de la firmă în perioadă, în analiză`,
              kind: 'band-clients',
            }
          : hasContracts
            ? {
                search: analyticsLinkOf({ tip: 'contracte', furnizor: linkCodeOf(view), period: view.period, dupa: 'institutie' }),
                hint: t`instituțiile care au atribuit contracte firmei în perioadă, în analiză`,
                kind: 'band-clients',
              }
            : undefined
      }
      note={
        <>
          <p>
            <Trans>
              „Din achizițiile ei directe”: valoarea achizițiilor directe ale instituției de la firmă, împărțită la valoarea tuturor achizițiilor directe ale instituției în aceeași
              perioadă. Calculat de Transparenta.eu, pentru primele cinci instituții.
            </Trans>
          </p>
          <p>
            <Trans>Instituțiile contractelor sunt numărate din contractele citite; valorile contractelor nu se adună aici.</Trans>
          </p>
        </>
      }
    >
      {strip.length > 1 ? (
        <div className="mb-10 max-w-4xl">
          <span className={CAPTION_CLASS}>
            <Trans>De la cine vin banii achizițiilor directe, {period}</Trans>
          </span>
          <ShareStrip className="mt-3" segments={strip} label={t`Împărțirea valorii achizițiilor directe pe instituții`} />
        </div>
      ) : null}
      <div className={hasDirect && hasContracts ? 'grid grid-cols-1 gap-10 lg:grid-cols-2 lg:gap-12' : 'max-w-3xl'}>
        {hasDirect ? (
          <div className="min-w-0">
            <span className={CAPTION_CLASS}>
              <Trans>Achiziții directe, după valoare</Trans>
            </span>
            <ClientRows className="mt-3" view={view} ranking={view.directClients} grain="direct" limit={limit} />
          </div>
        ) : null}
        {hasContracts ? (
          <div className="min-w-0">
            <span className={CAPTION_CLASS}>
              {view.contracts.complete ? <Trans>Contracte câștigate, după număr</Trans> : <Trans>Cele mai mari {view.contracts.scanned} contracte, după număr</Trans>}
            </span>
            <ClientRows className="mt-3" view={view} ranking={contracts} grain="contract" limit={limit} />
          </div>
        ) : null}
        {!hasDirect && !hasContracts ? <p className={EMPTY_CLASS}>{noRowsText(view, 'clients')}</p> : null}
      </div>
      {more ? (
        <button
          type="button"
          onClick={() => setAll((value) => !value)}
          aria-expanded={all}
          className="mt-3 inline-flex min-h-11 items-center text-sm font-medium text-foreground underline underline-offset-4 sm:min-h-0"
        >
          {all ? <Trans>Arată mai puține</Trans> : <Trans>Arată mai multe instituții</Trans>}
        </button>
      ) : null}
      {matrix.length > 1 || buyers.length > 1 ? (
        <div className="mt-12 grid grid-cols-1 gap-10 lg:grid-cols-12 lg:gap-8">
          {buyers.length > 1 ? (
            <div className="min-w-0 lg:col-span-4">
              <BuyersByYear buyers={buyers} partYear={view.partYear} picked={periodYear(view.period)} />
            </div>
          ) : null}
          {matrix.length > 1 ? (
            <div className={cn('min-w-0', buyers.length > 1 ? 'lg:col-span-8' : 'lg:col-span-12')}>
              <span className={CAPTION_CLASS}>
                <Trans>Cei mai mari clienți direcți din {DIRECT_COMPARABLE_FROM} încoace, an de an</Trans>
              </span>
              {steady ? <p className={cn('mt-1', QUIET_NOTE_CLASS)}>{steady}</p> : null}
              <PartyYearsMatrix
                className="mt-3"
                rows={matrix}
                year={periodYear(view.period)}
                kind="authority"
                nameOf={(cui) => clientName(view, cui)}
                caption={t`Achiziții directe de la firmă, lei fără TVA`}
                tips
              />
            </div>
          ) : null}
        </div>
      ) : null}
    </Band>
  )
}

const NAME_LINK = 'rounded-[1px] underline-offset-4 hover:underline focus-visible:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring'

/** What an institution bought from the firm in the period, in the analysis: the quiet link under its row. */
function BoughtLink({ view, buyer, grain }: { readonly view: SupplierView; readonly buyer: string; readonly grain: 'direct' | 'contract' }) {
  const search = analyticsLinkOf({ tip: grain === 'direct' ? 'directe' : 'contracte', cumparator: buyer, furnizor: linkCodeOf(view), period: view.period, dupa: 'inregistrari' })
  if (!search) return null
  return (
    <AnalyticsLink
      search={search}
      hint={grain === 'direct' ? t`ce a cumpărat instituția direct de la firmă în perioadă, în analiză` : t`contractele atribuite firmei de instituție în perioadă, în analiză`}
      kind={grain === 'direct' ? 'buyer-direct' : 'buyer-contracts'}
      className={QUIET_LINK_CLASS}
    >
      {grain === 'direct' ? <Trans>ce a cumpărat de la firmă</Trans> : <Trans>contractele cu firma</Trans>}
      <ArrowUpRight className="size-3" aria-hidden="true" />
    </AnalyticsLink>
  )
}

/**
 * The institutions that bought from the firm. The name opens the institution's page on the same period; a
 * direct-purchase row also says what the firm was to the institution — its share of the institution's own direct
 * purchases, and whether it led them; under the row, a quiet link opens what that institution bought from this firm.
 */
function ClientRows({
  view,
  ranking,
  grain,
  limit,
  className,
}: {
  readonly view: SupplierView
  readonly ranking: ClientRanking
  readonly grain: 'direct' | 'contract'
  readonly limit: number
  readonly className?: string
}) {
  const rows = ranking.rows.slice(0, limit)
  const measure = (row: (typeof rows)[number]) => (ranking.rankedBy === 'value' ? row.value : row.count)
  const top = Math.max(...rows.map((row) => measure(row) ?? 0), 1)
  return (
    <FillRows
      className={className}
      fill={grain === 'direct' ? 'bg-primary/70' : 'bg-chart-2'}
      rows={rows.map((row) => {
        const weight = grain === 'direct' ? view.weights.get(row.cui) : undefined
        const counted = grain === 'direct' ? directPurchasesCount(row.count) : contractsCount(row.count)
        const theirs =
          weight?.share != null
            ? weight.first
              ? t`cel mai mare furnizor direct al ei: ${percentText(weight.share, 0)} din achizițiile ei`
              : t`${percentText(weight.share, 0)} din achizițiile ei directe`
            : null
        const measured = measure(row)
        return {
          key: row.cui,
          label: (
            <Link to="/procurement/institutions/$cui" params={{ cui: row.cui }} search={periodLinkSearch(view.period)} className={NAME_LINK}>
              {clientName(view, row.cui)}
            </Link>
          ),
          fraction: measured === null ? null : measured / top,
          figure: ranking.rankedBy === 'value' ? (row.value === null ? '—' : moneyText(row.value)) : countText(row.count),
          meta: (
            <>
              {[ranking.rankedBy === 'value' ? counted : row.share !== null ? percentText(row.share, 0) : null, theirs].filter(Boolean).join(' · ')}
              <span className="mt-1 block">
                <BoughtLink view={view} buyer={row.cui} grain={grain} />
              </span>
            </>
          ),
        }
      })}
    />
  )
}

/** How many institutions bought directly from the firm, year by year: one bar a year, its figure above it. */
function BuyersByYear({
  buyers,
  partYear,
  picked,
}: {
  readonly buyers: readonly { readonly year: number; readonly count: number }[]
  readonly partYear: number | null
  readonly picked: number | null
}) {
  const max = Math.max(1, ...buyers.map((point) => point.count))
  return (
    <figure>
      <figcaption className={CAPTION_CLASS}>
        <Trans>Instituții care au cumpărat direct, pe an</Trans>
      </figcaption>
      <ol className="mt-3 flex h-40 items-end border-b" aria-label={t`Instituții cliente pe an`}>
        {buyers.map((point) => {
          const part = point.year === partYear
          return (
            <li key={point.year} className="h-full min-w-0 flex-1">
              <MarkTip tip={<TipLines value={institutionsCount(point.count)} label={part ? t`${partYear}: an în curs` : String(point.year)} />}>
                {/* The whole column is the target, its figure and the gap beside the bar included. */}
                <button
                  type="button"
                  aria-label={`${point.year}: ${institutionsCount(point.count)}`}
                  className="group flex h-full w-full flex-col items-center justify-end px-[3px] outline-none"
                >
                  <span
                    aria-hidden="true"
                    className={cn(
                      'mb-1 text-[0.6875rem] leading-none tabular-nums group-hover:font-semibold group-hover:text-foreground',
                      point.year === picked ? 'font-semibold text-foreground' : 'text-muted-foreground',
                    )}
                  >
                    {countText(point.count)}
                  </span>
                  <span
                    aria-hidden="true"
                    className={cn(
                      'block w-full rounded-t-sm transition-colors group-focus-visible:ring-2 group-focus-visible:ring-ring motion-reduce:transition-none',
                      point.count === 0
                        ? ''
                        : part
                          ? 'border border-b-0 border-dashed border-primary bg-primary/15 group-hover:bg-primary/30 group-data-[state$=open]:bg-primary/30'
                          : point.year === picked
                            ? 'bg-primary'
                            : 'bg-primary/45 group-hover:bg-primary/70 group-data-[state$=open]:bg-primary/70',
                    )}
                    style={{ height: `${point.count > 0 ? Math.max((point.count / max) * 78, 1.5) : 0}%` }}
                  />
                </button>
              </MarkTip>
            </li>
          )
        })}
      </ol>
      <div className="mt-1.5 flex text-[0.6875rem] tabular-nums text-muted-foreground" aria-hidden="true">
        {buyers.map((point) => (
          <span key={point.year} className={cn('min-w-0 flex-1 text-center', point.year === picked && 'font-semibold text-foreground')}>
            ’{String(point.year).slice(2)}
            {point.year === partYear ? <span className="ml-px inline-block size-1 rounded-full bg-current align-middle opacity-70" /> : null}
          </span>
        ))}
      </div>
      {partYear !== null && buyers.some((point) => point.year === partYear) ? (
        <p className={cn('mt-2 inline-flex items-center gap-1.5', QUIET_NOTE_CLASS)}>
          <span aria-hidden="true" className="size-1.5 rounded-full bg-muted-foreground/70" />
          {t`${partYear}: an în curs`}
        </p>
      ) : null}
    </figure>
  )
}
