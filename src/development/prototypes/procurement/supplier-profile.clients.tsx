import { useState } from 'react'
import { Link } from '@tanstack/react-router'
import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { ArrowUpRight } from 'lucide-react'
import { PartyYearsMatrix } from '@/features/procurement/components/profile/party-years-matrix'
import { contractsCount, countText, directPurchasesCount, moneyText, percentText } from '@/features/procurement/lib/home-format'
import { DIRECT_COMPARABLE_FROM } from '@/features/procurement/lib/home-model'
import { periodLinkSearch, periodYear } from '@/features/procurement/lib/profile-period'
import { periodText } from '@/features/procurement/lib/profile-period-text'
import { clientName, contractClients, type ClientRanking, type SupplierView } from '@/features/procurement/lib/supplier-model'
import { clientsLede, contractsClippedText, contractsStateText } from '@/features/procurement/lib/supplier-text'
import { cn } from '@/lib/utils'
import type { SupplierTimeline } from './supplier-profile.data'
import { analyticsLinkOf } from './supplier-profile.links'
import { AnalyticsLink, Band, CAPTION_CLASS, EMPTY_CLASS, FillRows, QUIET_LINK_CLASS, QUIET_NOTE_CLASS, ShareStrip, type StripSegment } from './supplier-profile.parts'

/**
 * „Cine cumpără de la firmă": how the direct-purchase money splits between
 * institutions (one strip: the largest five, then the rest), the institutions
 * ranked, what the firm is to each of them, how many buy year by year, and
 * who keeps coming back.
 *
 * `layout` is the open choice for the ranking: rows (the page today, with the
 * other side's share as a line under each name), or a mirror — each
 * institution's weight in the firm's sales against the firm's weight in the
 * institution's purchases, on one percent scale.
 */

export type ClientsLayout = 'randuri' | 'oglinda'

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

function emptyText(view: SupplierView): string {
  const period = periodText(view.period)
  if ((view.direct.count ?? 0) > 0) return t`Instituțiile care au cumpărat direct în ${period} nu sunt listate.`
  if (view.contracts.count > 0) return t`Instituțiile contractelor citite nu sunt publicate.`
  const awards = contractsStateText(view) ?? contractsClippedText(view)
  return awards !== null ? `${t`Nicio achiziție directă în ${period}.`} ${awards}` : t`Nicio vânzare în ${period}.`
}

export function ClientsBand({ view, timeline, layout }: { readonly view: SupplierView; readonly timeline: SupplierTimeline | undefined; readonly layout: ClientsLayout }) {
  const [all, setAll] = useState(false)
  const contracts = contractClients(view)
  const limit = all ? CLIENTS_ALL : CLIENTS_SHOWN
  const more = Math.max(view.directClients.rows.length, contracts.rows.length) > CLIENTS_SHOWN
  const hasDirect = view.directClients.rows.length > 0
  const hasContracts = contracts.rows.length > 0
  const strip = stripOf(view)
  const matrix = view.clientYears.filter((row) => row.total > 0)
  // The series names only the years with a purchase: a year between them had none, and is drawn as none.
  const counted = new Map((timeline?.buyersByYear ?? []).map((point) => [point.year, point.count]))
  const firstBuyerYear = Math.max(DIRECT_COMPARABLE_FROM, Math.min(...counted.keys()))
  const lastBuyerYear = view.partYear ?? view.latest
  const buyers = counted.size > 0 ? Array.from({ length: Math.max(0, lastBuyerYear - firstBuyerYear + 1) }, (_, index) => ({ year: firstBuyerYear + index, count: counted.get(firstBuyerYear + index) ?? 0 })) : []
  const period = periodText(view.period)
  return (
    <Band
      id="clienti"
      title={<Trans>Cine cumpără de la firmă</Trans>}
      lede={clientsLede(view)}
      analysis={
        hasDirect
          ? { search: analyticsLinkOf({ tip: 'directe', furnizor: view.cui, period: view.period, dupa: 'institutie' }), hint: t`instituțiile care au cumpărat direct de la firmă în perioadă, în analiză`, kind: 'band-clients' }
          : hasContracts
            ? { search: analyticsLinkOf({ tip: 'contracte', furnizor: view.cui, period: view.period, dupa: 'institutie' }), hint: t`instituțiile care au atribuit contracte firmei în perioadă, în analiză`, kind: 'band-clients' }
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
            {layout === 'oglinda' && view.weights.size > 0 ? <MirrorRows className="mt-3" view={view} /> : <ProtoClientRows className="mt-3" view={view} ranking={view.directClients} grain="direct" limit={limit} />}
          </div>
        ) : null}
        {hasContracts ? (
          <div className="min-w-0">
            <span className={CAPTION_CLASS}>{view.contracts.complete ? <Trans>Contracte câștigate, după număr</Trans> : <Trans>Cele mai mari {view.contracts.scanned} contracte, după număr</Trans>}</span>
            <ProtoClientRows className="mt-3" view={view} ranking={contracts} grain="contract" limit={limit} />
          </div>
        ) : null}
        {!hasDirect && !hasContracts ? <p className={EMPTY_CLASS}>{emptyText(view)}</p> : null}
      </div>
      {more ? (
        <button type="button" onClick={() => setAll((value) => !value)} aria-expanded={all} className="mt-3 inline-flex min-h-11 items-center text-sm font-medium text-foreground underline underline-offset-4 sm:min-h-0">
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
              <PartyYearsMatrix
                className="mt-3"
                rows={matrix}
                year={periodYear(view.period)}
                kind="authority"
                nameOf={(cui) => clientName(view, cui)}
                caption={t`Achiziții directe de la firmă, lei fără TVA`}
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
  const search = analyticsLinkOf({ tip: grain === 'direct' ? 'directe' : 'contracte', cumparator: buyer, furnizor: view.cui, period: view.period, dupa: 'inregistrari' })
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
 * The institutions that bought from the firm, as the live page's rows (`ClientRows`) say them: the name opens the
 * institution's page on the same period, a direct-purchase row says what the firm was to the institution. Here the row
 * is not one link: under it, a second one opens what that institution bought from this firm.
 */
function ProtoClientRows({ view, ranking, grain, limit, className }: { readonly view: SupplierView; readonly ranking: ClientRanking; readonly grain: 'direct' | 'contract'; readonly limit: number; readonly className?: string }) {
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
function BuyersByYear({ buyers, partYear, picked }: { readonly buyers: readonly { readonly year: number; readonly count: number }[]; readonly partYear: number | null; readonly picked: number | null }) {
  const max = Math.max(1, ...buyers.map((point) => point.count))
  return (
    <figure>
      <figcaption className={CAPTION_CLASS}>
        <Trans>Instituții care au cumpărat direct, pe an</Trans>
      </figcaption>
      <ol className="mt-3 flex h-40 items-end gap-1.5 border-b" aria-label={t`Instituții cliente pe an`}>
        {buyers.map((point) => {
          const part = point.year === partYear
          return (
            <li key={point.year} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end" title={`${point.year}: ${countText(point.count)}`}>
              <span className={cn('mb-1 text-[0.6875rem] leading-none tabular-nums', point.year === picked ? 'font-semibold text-foreground' : 'text-muted-foreground')}>
                <span className="sr-only">{point.year}: </span>
                {countText(point.count)}
              </span>
              <span
                aria-hidden="true"
                className={cn('block w-full rounded-t-sm', point.count === 0 ? '' : part ? 'border border-b-0 border-dashed border-primary bg-primary/15' : point.year === picked ? 'bg-primary' : 'bg-primary/45')}
                style={{ height: `${point.count > 0 ? Math.max((point.count / max) * 78, 1.5) : 0}%` }}
              />
            </li>
          )
        })}
      </ol>
      <div className="mt-1.5 flex gap-1.5 text-[0.6875rem] tabular-nums text-muted-foreground" aria-hidden="true">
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

/**
 * The relationship read from both sides, on one percent scale: to the left of
 * the centre how much of the firm's direct sales come from the institution, to
 * the right how much of the institution's own direct purchases go to the firm.
 * Only the institutions whose own totals were read (the largest five).
 */
function MirrorRows({ view, className }: { readonly view: SupplierView; readonly className?: string }) {
  const rows = view.directClients.rows.flatMap((row) => {
    const weight = view.weights.get(row.cui)
    return weight ? [{ row, weight }] : []
  })
  const bar = (fraction: number | null, side: 'left' | 'right', fill: string) => (
    <span className={cn('flex h-2.5 bg-muted', side === 'left' && 'justify-end')} aria-hidden="true">
      {fraction !== null ? <span className={cn('block h-full', fill)} style={{ width: `${Math.min(Math.max(fraction * 100, 0.8), 100).toFixed(1)}%` }} /> : null}
    </span>
  )
  return (
    <div className={className}>
      <div className="grid grid-cols-2 gap-x-3 border-b border-border/70 pb-2 text-xs text-muted-foreground">
        <span className="text-right">
          <Trans>din vânzările firmei</Trans>
        </span>
        <span>
          <Trans>din achizițiile instituției</Trans>
        </span>
      </div>
      <ol className="divide-y divide-border/70 border-b border-border/70">
        {rows.map(({ row, weight }) => (
          <li key={row.cui} className="py-3">
            <Link
              to="/procurement/institutions/$cui"
              params={{ cui: row.cui }}
              search={periodLinkSearch(view.period)}
              className="block text-center text-sm leading-snug text-foreground underline-offset-4 hover:underline focus-visible:underline"
            >
              {clientName(view, row.cui)}
            </Link>
            <div className="mt-2 grid grid-cols-2 items-center gap-x-1">
              {bar(row.share, 'left', 'bg-primary')}
              {bar(weight.share, 'right', 'bg-chart-2')}
            </div>
            <div className="mt-1.5 grid grid-cols-2 gap-x-1 text-xs tabular-nums">
              <span className="text-right">
                <span className="font-semibold text-foreground">{row.share !== null ? percentText(row.share, row.share < 0.1 ? 1 : 0) : '—'}</span>
                <span className="text-muted-foreground"> · {row.value !== null ? moneyText(row.value) : directPurchasesCount(row.count)}</span>
              </span>
              <span>
                <span className="font-semibold text-foreground">{weight.share !== null ? percentText(weight.share, weight.share < 0.1 ? 1 : 0) : '—'}</span>
                {weight.first ? <span className="text-muted-foreground"> · {t`cel mai mare furnizor direct al ei`}</span> : null}
              </span>
            </div>
            <div className="mt-2 text-center">
              <BoughtLink view={view} buyer={row.cui} grain="direct" />
            </div>
          </li>
        ))}
      </ol>
      <p className={cn('mt-3', QUIET_NOTE_CLASS)}>
        <Trans>Achiziții directe, primele {rows.length} instituții după valoare, {periodText(view.period)}. Aceeași scară, 0–100%, de o parte și de alta.</Trans>
      </p>
    </div>
  )
}
