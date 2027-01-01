import { Link } from '@tanstack/react-router'
import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { ArrowUpRight } from 'lucide-react'
import { SignInToSeeMore } from '@/components/auth/sign-in-to-see-more'
import { usePagingGate } from '@/components/auth/use-paging-gate'
import { HubLoadError, HubPending } from '@/features/statistics/components/hub/hub-chrome'
import { ApiAuthRequiredError } from '@/lib/api/auth-required'
import { reportedNumber } from '@/features/private-companies/lib/financial-qualification'
import { useLinkLanguage } from '@/lib/hooks/use-link-language'
import type { ProcurementProfileAwardOrder } from '@/schemas/procurement-buyer'
import { useProcurementSupplierAwardTotals } from '../../hooks/use-procurement-supplier'
import { isPersonCode } from '../../lib/buyer-links'
import { countyName } from '../../lib/buyer-text'
import { countText, directPurchasesCount, moneyText, percentText } from '../../lib/home-format'
import { DIRECT_COMPARABLE_FROM } from '../../lib/home-model'
import { periodLinkSearch, periodYear } from '../../lib/profile-period'
import { periodText } from '../../lib/profile-period-text'
import type { AwardPartner } from '../../lib/supplier-awards-model'
import { analyticsLinkOf, linkCodeOf } from '../../lib/supplier-links'
import { clientLabel, contractClients, type ClientRanking, type ProcedureMix, type SupplierView } from '../../lib/supplier-model'
import { awardsCount, clientsLede, contractsClippedText, contractsStateText, firstSaleText, noRowsText, partnersLede, steadyLede, timesCount } from '../../lib/supplier-text'
import { CompactRank, PairPurchasesLink } from '../profile/compact-rank'
import { PeriodContracts, type MoneyState } from '../profile/contracts-band'
import { PartyYearsMatrix } from '../profile/party-years-matrix'
import { ReadingBand } from '../profile/profile-bands'
import { rankLines } from '../profile/rank-lines'
import { AnalyticsLink, Band, CAPTION_CLASS, EMPTY_CLASS, OUT_LINK_CLASS, QUIET_NOTE_CLASS, ShareStrip } from './supplier-parts'

/**
 * The firm page's own bands: who buys from it, its contracts with the firms
 * it wins with, and what the page is about. What it draws as an institution's
 * page does is in `../profile/`. Every link into the analysis carries the
 * firm (`linkCodeOf`: none for a code the API withholds).
 */

/** The prefix of the page's band titles' ids. */
export const SUPPLIER_IDS = 'supplier'

const CLIENTS_SHOWN = 10
const COUNTIES_SHOWN = 6
const PARTNERS_SHOWN = 6

const NAME_LINK = 'underline-offset-4 hover:underline'

/** Whether an institution's code may travel in an address: one the site has a name for, never a person's. */
const isLinkedClient = (view: SupplierView, cui: string) => !isPersonCode(cui) && view.names.has(cui)

/** An institution by its name, a link to its page; one the site has no name for by its code, unlinked; a person's code never printed. */
function ClientName({ view, cui }: { readonly view: SupplierView; readonly cui: string }) {
  const language = useLinkLanguage()
  if (!isLinkedClient(view, cui)) return clientLabel(view, cui)
  return (
    <Link to="/procurement/institutions/$cui" params={{ cui }} search={{ ...periodLinkSearch(view.period), ...language }} preload={false} className={NAME_LINK}>
      {clientLabel(view, cui)}
    </Link>
  )
}

// ─────────────────────────────────────────────────────── who buys ──

/**
 * Who buys: the period's first institutions in one line each, the ones that
 * come back, and the counties the money comes from. A firm with no direct
 * purchase in the period is told by the institutions of its contracts.
 */
export function ClientsBand({ view }: { readonly view: SupplierView }) {
  const language = useLinkLanguage()
  // By its contracts only where the period has no direct purchase: a direct ranking not given is said as that.
  const byDirect = (view.direct.count ?? 0) > 0 || view.directClients.rows.length > 0 || contractClients(view).rows.length === 0
  const ranking = byDirect ? view.directClients : contractClients(view)
  const matrix = view.clientYears.filter((row) => row.total > 0)
  const steady = steadyLede(view, matrix)
  const tip = byDirect ? 'directe' : 'contracte'
  return (
    <Band
      id="clienti"
      idPrefix={SUPPLIER_IDS}
      title={byDirect ? <Trans>Cine cumpără direct de la firmă</Trans> : <Trans>Cine cumpără de la firmă</Trans>}
      lede={clientsLede(view)}
      analysis={
        ranking.rows.length > 0
          ? {
              search: analyticsLinkOf({ tip, furnizor: linkCodeOf(view), period: view.period, dupa: 'institutie' }),
              hint: byDirect
                ? t`instituțiile care au cumpărat direct de la firmă în perioadă, în analiză`
                : t`instituțiile care au atribuit contracte firmei în perioadă, în analiză`,
              kind: 'band-clients',
            }
          : undefined
      }
      note={
        view.weights.size > 0 ? (
          <p>
            <Trans>
              „Din achizițiile ei directe”: valoarea achizițiilor directe ale instituției de la firmă, împărțită la valoarea tuturor achizițiilor directe ale instituției în aceeași
              perioadă. Calculat de Transparenta.eu, pentru primele cinci instituții.
            </Trans>
          </p>
        ) : undefined
      }
    >
      <div className="grid gap-10 lg:grid-cols-12 lg:gap-12">
        <div className="min-w-0 lg:col-span-5">
          <h3 className={CAPTION_CLASS}>
            {byDirect ? (
              <Trans>Primii clienți, {periodText(view.period)}</Trans>
            ) : view.contracts.complete ? (
              <Trans>Contracte și acorduri-cadru câștigate, după număr</Trans>
            ) : (
              <Trans>Cele mai mari {awardsCount(view.contracts.scanned)}, după număr</Trans>
            )}
          </h3>
          {ranking.rows.length === 0 ? <p className={`mt-3 ${EMPTY_CLASS}`}>{noRowsText(view, 'clients')}</p> : <Clients view={view} ranking={ranking} byDirect={byDirect} />}
        </div>
        {matrix.length > 1 ? (
          <div className="min-w-0 lg:col-span-7">
            <h3 className={CAPTION_CLASS}>
              <Trans>Cei mai mari din {DIRECT_COMPARABLE_FROM} încoace, an de an</Trans>
            </h3>
            {steady ? <p className={`mt-1 ${QUIET_NOTE_CLASS}`}>{steady}</p> : null}
            <PartyYearsMatrix
              className="mt-3"
              rows={matrix}
              year={periodYear(view.period)}
              kind="authority"
              nameOf={(cui) => clientLabel(view, cui)}
              linked={(cui) => isLinkedClient(view, cui)}
              language={language}
              caption={t`Achiziții directe de la firmă, lei fără TVA`}
              tips
            />
          </div>
        ) : null}
      </div>
      <CountiesStrip view={view} />
    </Band>
  )
}

function Clients({ view, ranking, byDirect }: { readonly view: SupplierView; readonly ranking: ClientRanking; readonly byDirect: boolean }) {
  return (
    <CompactRank
      className="mt-3"
      label={t`Instituțiile care au cumpărat de la firmă, de la cea mai mare`}
      lines={rankLines({
        rows: ranking.rows.slice(0, CLIENTS_SHOWN),
        rankedBy: ranking.rankedBy,
        keyOf: (row) => row.cui,
        nameOf: (row) => <ClientName view={view} cui={row.cui} />,
        // The number of the firm's awards holds framework agreements too: the caption over the list names it.
        countOf: byDirect ? directPurchasesCount : countText,
        // Direct purchases only: the contracts' institutions are ranked by number (`contractClients`).
        moneyOf: (row, money) => (
          <PairPurchasesLink
            search={
              isLinkedClient(view, row.cui) ? analyticsLinkOf({ tip: 'directe', cumparator: row.cui, furnizor: linkCodeOf(view), period: view.period, dupa: 'inregistrari' }) : null
            }
            buyer={clientLabel(view, row.cui)}
            firm={view.name}
            money={money}
          />
        ),
      })}
    />
  )
}

/** The counties the direct purchases' money comes from: a share needs the money, and two counties to split it. */
function CountiesStrip({ view }: { readonly view: SupplierView }) {
  if (view.countiesOf !== 'direct' || view.countiesRankedBy !== 'value') return null
  const counties = view.counties.filter((row) => (row.share ?? 0) > 0).slice(0, COUNTIES_SHOWN)
  if (counties.length < 2) return null
  const rest = Math.max(0, 1 - counties.reduce((sum, row) => sum + (row.share ?? 0), 0))
  return (
    <div className="mt-12">
      <h3 className={CAPTION_CLASS}>
        <Trans>Din ce județe vin banii</Trans>
      </h3>
      <ShareStrip
        className="mt-3"
        label={t`Achizițiile directe, după județul instituției`}
        segments={[
          ...counties.map((row) => ({ key: row.code, label: countyName(row.code), fraction: row.share ?? 0, figure: percentText(row.share ?? 0, 0) })),
          ...(rest >= 0.005 ? [{ key: 'rest', label: t`Restul`, fraction: rest, figure: percentText(rest, 0), rest: true }] : []),
        ]}
      />
    </div>
  )
}

// ─────────────────────────────────────────────────────── its contracts ──

/** The period's awards by procedure, as read. */
export interface ProceduresRead {
  readonly data: ProcedureMix | undefined
  readonly isError: boolean
  readonly retry: () => void
}

/** The API's refusal of the awards' later page, as the paging gate reads it (the read keeps the first page and says only that). */
const PAGE_REFUSED = new ApiAuthRequiredError()

/**
 * The firm's contracts. A code whose awards are being read, are not listed or
 * cannot be read gets the awards' state in the page's one sentence for it, and
 * nothing more is asked about it; a read that failed is offered again.
 */
export function FirmContracts({
  view,
  retry,
  procedures,
  order,
  onOrder,
}: {
  readonly view: SupplierView
  /** Reads the awards again; null unless their own read failed. */
  readonly retry: (() => void) | null
  readonly procedures: ProceduresRead
  readonly order: ProcurementProfileAwardOrder
  readonly onOrder: (order: ProcurementProfileAwardOrder) => void
}) {
  const state = contractsStateText(view)
  return (
    <Band id="contracte" idPrefix={SUPPLIER_IDS} title={<Trans>Contractele</Trans>} lede={state === null ? contractsClippedText(view) : null}>
      {state === null && view.awards ? (
        <ReadContracts view={view} window={view.awards.window} procedures={procedures} order={order} onOrder={onOrder} />
      ) : view.awardsState === 'pending' ? (
        <HubPending rows={6} />
      ) : retry ? (
        <HubLoadError onRetry={retry} />
      ) : (
        <p className={EMPTY_CLASS}>{state}</p>
      )}
    </Band>
  )
}

function ReadContracts({
  view,
  window,
  procedures,
  order,
  onOrder,
}: {
  readonly view: SupplierView
  readonly window: { readonly from: string; readonly to: string | null }
  readonly procedures: ProceduresRead
  readonly order: ProcurementProfileAwardOrder
  readonly onOrder: (order: ProcurementProfileAwardOrder) => void
}) {
  const totals = useProcurementSupplierAwardTotals(window.to !== null ? { cui: view.cui, from: window.from, to: window.to } : null)
  const money: MoneyState = window.to === null || totals.isError ? 'none' : !totals.data ? 'pending' : totals.data.kind === 'withheld' ? 'withheld' : totals.data.figures
  const undated = view.contracts.undated
  return (
    <PeriodContracts
      side="firm"
      cui={view.cui}
      period={view.period}
      money={money}
      procedures={procedures.isError ? { retry: procedures.retry } : procedures.data?.served ? procedures.data : null}
      order={order}
      onOrder={onOrder}
      all={analyticsLinkOf({ tip: 'contracte', furnizor: linkCodeOf(view), period: view.period, dupa: 'inregistrari' })}
      footer={
        undated > 0 ? (
          <p className={`mt-3 ${QUIET_NOTE_CLASS}`}>{t`${countText(undated)} dintre contractele firmei nu au dată de atribuire și nu apar în nicio perioadă.`}</p>
        ) : null
      }
    >
      <Partners view={view} />
    </PeriodContracts>
  )
}

/** With whom it wins, in one line: the partners' names with how often they won together. */
function Partners({ view }: { readonly view: SupplierView }) {
  // The awards past the first page are a signed-in reader's (owner, 1 December 2026): held back or refused, the partners
  // are those of the largest awards, and signing in reads the rest. The list below has one page for everyone.
  const held = view.awards?.pastFirstPage
  const gate = usePagingGate({ hasMore: held !== undefined, error: held === 'refused' ? PAGE_REFUSED : undefined })
  if (view.contracts.together === 0) return null
  return (
    <div>
      <h3 className={CAPTION_CLASS}>
        <Trans>Cu cine câștigă în asociere</Trans>
      </h3>
      <p className="mt-1 max-w-[75ch] text-sm leading-relaxed text-muted-foreground">
        {partnersLede(view)} <Trans>SEAP publică valoarea întregului contract, nu partea fiecărei firme: suma firmei nu le cuprinde.</Trans>
      </p>
      <ul className="mt-3 flex flex-wrap gap-x-6 gap-y-2 text-sm">
        {view.contracts.partners.slice(0, PARTNERS_SHOWN).map((partner) => (
          <li key={partner.key}>
            <span className="font-medium">
              <PartnerName view={view} partner={partner} />
            </span>{' '}
            <span className="text-xs text-muted-foreground">{timesCount(partner.contracts)}</span>
          </li>
        ))}
      </ul>
      {gate === 'sign-in' || gate === 'renew' ? <SignInToSeeMore state={gate} className="mt-3" /> : null}
    </div>
  )
}

/** A supplier the API shows opens its own page; a company named from the register, its contracts in the analysis; anyone else stays a name. */
function PartnerName({ view, partner }: { readonly view: SupplierView; readonly partner: AwardPartner }) {
  const language = useLinkLanguage()
  const { link, label } = partner
  const className = 'underline decoration-border underline-offset-4 hover:decoration-foreground'
  if (link?.to === 'supplier') {
    return (
      <Link to="/procurement/suppliers/$cui" params={{ cui: link.code }} search={{ ...periodLinkSearch(view.period), ...language }} className={className}>
        {label}
      </Link>
    )
  }
  if (link?.to === 'winner') {
    return (
      <AnalyticsLink
        search={analyticsLinkOf({ tip: 'contracte', furnizor: link.code, period: view.period, dupa: 'inregistrari' })}
        hint={t`contractele câștigate de partener în perioadă, în analiză`}
        kind="partner"
        className={className}
      >
        {label}
      </AnalyticsLink>
    )
  }
  return label
}

// ──────────────────────────────────────────────────────────── the firm ──

/** The page's words, then the firm's size and its history in SEAP, and the source, said once. */
export function FirmBand({ view }: { readonly view: SupplierView }) {
  const language = useLinkLanguage()
  const { company } = view
  const latest = company?.latest ?? null
  // Only what the statement's check admits, as on the firm's own page: a value held back is no figure.
  const turnover = latest && reportedNumber(latest, 'turnover')
  const employees = latest && reportedNumber(latest, 'employees')
  const facts = [
    view.firstYear !== null ? { term: t`Prima vânzare în SEAP`, value: firstSaleText(view.firstYear, view.contractYearsCovered) } : null,
    latest && turnover !== null ? { term: t`Cifra de afaceri, ${latest.fiscalYear}`, value: moneyText(turnover) } : null,
    latest && employees !== null ? { term: t`Angajați, ${latest.fiscalYear}`, value: countText(employees) } : null,
    company
      ? {
          term: t`Firma`,
          value: (
            <Link to="/companies/$cui" params={{ cui: view.cui }} search={language} className={OUT_LINK_CLASS}>
              <Trans>Profilul firmei</Trans>
              <ArrowUpRight className="size-3.5" aria-hidden="true" />
            </Link>
          ),
        }
      : null,
  ].filter((fact): fact is NonNullable<typeof fact> => fact !== null)
  return (
    <ReadingBand idPrefix={SUPPLIER_IDS} facts={facts} through={view.cutoff.direct}>
      {turnover !== null ? (
        <p>
          <Trans>
            Cifra de afaceri (ONRC, ANAF) e aici doar ca măsură a mărimii firmei. Nu o împărțim la vânzările către stat: un contract se întinde pe mai mulți ani, iar valoarea lui
            nu e o plată.
          </Trans>
        </p>
      ) : null}
    </ReadingBand>
  )
}
