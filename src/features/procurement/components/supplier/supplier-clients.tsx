import { useState } from 'react'
import { Link } from '@tanstack/react-router'
import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { ArrowUpRight } from 'lucide-react'
import { CountByYear } from '../profile/profile-time-charts'
import { countYearsOf } from '../../lib/profile-model'
import { ShowMoreButton } from '../profile/show-more'
import { PartyYearsMatrix } from '../profile/party-years-matrix'
import { contractsCount, countText, directPurchasesCount, institutionsCount, moneyText, percentText } from '../../lib/home-format'
import { DIRECT_COMPARABLE_FROM } from '../../lib/home-model'
import { periodLinkSearch, periodYear } from '../../lib/profile-period'
import { periodText } from '../../lib/profile-period-text'
import { clientName, contractClients, type ClientRanking, type SupplierView } from '../../lib/supplier-model'
import { clientsLede, noRowsText, steadyLede } from '../../lib/supplier-text'
import { useLinkLanguage, type LinkLanguage } from '@/lib/hooks/use-link-language'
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
  const language = useLinkLanguage()
  const contracts = contractClients(view)
  const limit = all ? CLIENTS_ALL : CLIENTS_SHOWN
  const more = Math.max(view.directClients.rows.length, contracts.rows.length) > CLIENTS_SHOWN
  const hasDirect = view.directClients.rows.length > 0
  const hasContracts = contracts.rows.length > 0
  const strip = stripOf(view)
  const matrix = view.clientYears.filter((row) => row.total > 0)
  // The series names only the years with a purchase: a year between them had none, and is drawn as none.
  const buyers = countYearsOf(view.buyersByYear, view.partYear ?? view.latest)
  const { partYear } = view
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
            <ClientRows className="mt-3" view={view} ranking={view.directClients} grain="direct" limit={limit} language={language} />
          </div>
        ) : null}
        {hasContracts ? (
          <div className="min-w-0">
            <span className={CAPTION_CLASS}>
              {view.contracts.complete ? <Trans>Contracte câștigate, după număr</Trans> : <Trans>Cele mai mari {view.contracts.scanned} contracte, după număr</Trans>}
            </span>
            <ClientRows className="mt-3" view={view} ranking={contracts} grain="contract" limit={limit} language={language} />
          </div>
        ) : null}
        {!hasDirect && !hasContracts ? <p className={EMPTY_CLASS}>{noRowsText(view, 'clients')}</p> : null}
      </div>
      {more ? <ShowMoreButton expanded={all} onToggle={() => setAll((value) => !value)} more={<Trans>Arată mai multe instituții</Trans>} /> : null}
      {matrix.length > 1 || buyers.length > 1 ? (
        <div className="mt-12 grid grid-cols-1 gap-10 lg:grid-cols-12 lg:gap-8">
          {buyers.length > 1 ? (
            <div className="min-w-0 lg:col-span-4">
              <CountByYear
                points={buyers}
                partYear={partYear}
                partLabel={partYear !== null ? t`${partYear}: an incomplet` : ''}
                picked={periodYear(view.period)}
                caption={<Trans>Instituții care au cumpărat direct, pe an</Trans>}
                label={t`Instituții cliente pe an`}
                countOf={institutionsCount}
              />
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
                language={language}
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
  language,
  className,
}: {
  readonly view: SupplierView
  readonly ranking: ClientRanking
  readonly grain: 'direct' | 'contract'
  readonly limit: number
  readonly language: LinkLanguage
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
            <Link to="/procurement/institutions/$cui" params={{ cui: row.cui }} search={{ ...periodLinkSearch(view.period), ...language }} className={NAME_LINK}>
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
