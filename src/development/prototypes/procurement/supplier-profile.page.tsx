import type { ReactNode } from 'react'
import { useNavigate, useSearch } from '@tanstack/react-router'
import { t } from '@lingui/core/macro'
import { Trans, useLingui } from '@lingui/react/macro'
import { Building2, ChartColumn, Gavel, Handshake, Landmark, ListOrdered, MapPin, Package } from 'lucide-react'
import { RuledFrame } from '@/components/landing-skin/ruled-frame'
import { CaRecordsOffError } from '@/features/procurement/api/procurement-contract-award-api'
import { supplierAwardsRequestOf } from '@/features/procurement/api/procurement-supplier-awards'
import { HomeSectionNav } from '@/features/procurement/components/home/home-section-nav'
import { moneyFact } from '@/features/procurement/components/profile/profile-facts'
import { ProfileFallbackNotice } from '@/features/procurement/components/profile/profile-fallback-notice'
import { ProfileYearsChart } from '@/features/procurement/components/profile/profile-years-chart'
import { useProcurementSupplier, useProcurementSupplierAwards, useProcurementSupplierDirect } from '@/features/procurement/hooks/use-procurement-supplier'
import { changeText } from '@/features/procurement/lib/buyer-text'
import { directPurchasesCount } from '@/features/procurement/lib/home-format'
import type { HomeSection } from '@/features/procurement/lib/home-links'
import { DIRECT_COMPARABLE_FROM, homeYear } from '@/features/procurement/lib/home-model'
import { newestYearWithRecords } from '@/features/procurement/lib/profile-model'
import { RECENT, answersChoice, periodChoice, periodYear, type PeriodChoice } from '@/features/procurement/lib/profile-period'
import { periodBeforeText, periodText } from '@/features/procurement/lib/profile-period-text'
import { clientName, contractClients, contractHistoryWhole, hasAnyRecord, isEmptyYear, scanIsWhole, supplierView, type SupplierAwardsState, type SupplierView } from '@/features/procurement/lib/supplier-model'
import { HubLoadError, HubPending } from '@/features/statistics/components/hub/hub-chrome'
import { HubFiguresBand, type HubFact } from '@/features/statistics/components/hub/hub-figures'
import { cn } from '@/lib/utils'
import type { ProcurementSupplierGrain } from '@/schemas/procurement-supplier'
import { FirmBand, HowBand, LargestBand, PartnersBand, WhatBand, WhereBand } from './supplier-profile.bands'
import { ClientsBand, type ClientsLayout } from './supplier-profile.clients'
import { useSupplierTimeline } from './supplier-profile.data'
import { ProtoHead, ProtoHeadPending } from './supplier-profile.head'
import { analyticsLinkOf, comparableYears } from './supplier-profile.links'
import { AnalyticsLink, Band, EMPTY_CLASS } from './supplier-profile.parts'
import { SalesFigure, SalesToggle, type SalesView } from './supplier-profile.sales'

/**
 * `/development/procurement/supplier-profile` — the firm's procurement page in
 * the company profile's and the national budget page's language: a compact
 * head, the pinned icon bar, the figures, then one unnumbered band per
 * question, the caveats behind one marker per band.
 *
 * It reads the dev API through the supplier page's own hooks (so the period
 * choice, the D6 rules and the awards' states are the page's) plus two reads
 * of its own, the second one late (`supplier-profile.data.ts`). The firm and the period come from
 * the address (`cui`, `year`), as do the band choices (`timp`, `ce`, `mari`).
 */

// ────────────────────────────────────────────────────────── the firms ──

interface TestFirm {
  readonly cui: string
  readonly name: () => string
  readonly what: () => string
  /** The period that shows the state the firm is here for, where the last twelve months do not. */
  readonly year?: number
}

/** Real firms that stress the design, each in a different way. */
const TEST_FIRMS: readonly TestFirm[] = [
  { cui: '8971726', name: () => 'Vodafone', what: () => t`mare: sute de instituții, licitații și achiziții directe, asocieri` },
  { cui: '2816464', name: () => 'Dedeman', what: () => t`aproape numai achiziții directe, mii de instituții` },
  { cui: '43009216', name: () => t`Un client domină`, what: () => t`mică: două instituții, una cu 87% din bani` },
  { cui: '6005180', name: () => t`Doar contracte`, what: () => t`nicio achiziție directă în perioadă, două contracte` },
  { cui: '32922092', name: () => t`O singură achiziție`, what: () => t`o singură înregistrare în tot SEAP-ul, la o singură instituție` },
  { cui: '103029862', name: () => t`Cod nepublicat`, what: () => t`API-ul nu afișează codul: pagina nu arată nicio cifră`, year: 2024 },
]

const CUI = /^\d{1,12}$/
const GRAINS: readonly ProcurementSupplierGrain[] = ['directe', 'contracte']

interface ProtoState {
  readonly cui: string
  readonly choice: PeriodChoice
  readonly sales: SalesView
  readonly ce: ProcurementSupplierGrain | undefined
  readonly mari: ProcurementSupplierGrain | undefined
  readonly patch: (next: Readonly<Record<string, string | number | undefined>>) => void
}

/** The address as the page reads it. The router parses search values, so a CUI or a year arrives as a number. */
function useProtoState(): ProtoState {
  const search = useSearch({ strict: false }) as Record<string, unknown>
  const navigate = useNavigate()
  const text = (key: string) => (typeof search[key] === 'string' || typeof search[key] === 'number' ? String(search[key]) : '')
  const cui = CUI.test(text('cui')) ? text('cui') : (TEST_FIRMS[0]?.cui ?? '')
  const year = Number(text('year'))
  const grain = (key: string) => GRAINS.find((option) => option === text(key))
  // A change stays where the reader is; the harness's own keys (`v`, `layout`) ride along with the rest.
  const patch = (next: Readonly<Record<string, string | number | undefined>>) =>
    void navigate({ to: '.', search: (previous: Record<string, unknown>) => ({ ...previous, ...next }), replace: true, resetScroll: false })
  return {
    cui,
    choice: periodChoice(text('year') && Number.isInteger(year) ? year : undefined, homeYear()),
    sales: text('timp') === 'luni' ? 'luni' : 'ani',
    ce: grain('ce'),
    mari: grain('mari'),
    patch,
  }
}

/** The prototype's own strip, not part of the design: which real firm the page shows. */
function FirmSwitch({ cui, patch }: Pick<ProtoState, 'cui' | 'patch'>) {
  return (
    <div className="border-b bg-muted/40" data-prototype-chrome>
      <RuledFrame className="flex flex-wrap items-center gap-x-3 gap-y-2 py-2.5 text-xs">
        <span className="text-muted-foreground">
          <Trans>Prototip · firmă de probă</Trans>
        </span>
        {TEST_FIRMS.map((firm) => (
          <button
            key={firm.cui}
            type="button"
            aria-pressed={firm.cui === cui}
            title={firm.what()}
            // Another firm opens on its own period and band choices.
            // As a number, so the address reads `cui=8971726` (a digit string would be written quoted).
            onClick={() => patch({ cui: Number(firm.cui), year: firm.year, ce: undefined, mari: undefined })}
            className={cn('inline-flex min-h-8 items-center rounded-sm border px-2.5 font-medium transition-colors', firm.cui === cui ? 'border-foreground bg-foreground text-background' : 'bg-background text-foreground hover:border-foreground/40')}
          >
            {firm.name()}
          </button>
        ))}
        <span className="min-w-0 text-muted-foreground">{TEST_FIRMS.find((firm) => firm.cui === cui)?.what() ?? t`CUI ${cui}`}</span>
      </RuledFrame>
    </div>
  )
}

// ───────────────────────────────────────────────────────── the figures ──

/** Up to four figures: the period's direct sales and contracts, the institutions, the largest client's share — the page's own rules. */
function supplierFacts(view: SupplierView): HubFact[] {
  const { cui, period } = view
  const year = periodText(period)
  const toBand = (id: string) => (label: ReactNode, className: string) => (
    <a href={`#${id}`} className={className}>
      {label}
    </a>
  )
  const facts: HubFact[] = []
  if (view.direct.value !== null && (view.direct.count ?? 0) > 0) {
    // No change for 2019 (the year before is legacy SEAP) nor for the year in progress (its last months may still be filling).
    const change = view.directPrev ? changeText(view.direct.value, view.directPrev.value) : null
    facts.push({
      key: 'direct',
      ...moneyFact(view.direct.value),
      label: t`Vânzări directe, ${year}`,
      note: [view.direct.count !== null ? directPurchasesCount(view.direct.count) : null, change ? t`${change} față de ${periodBeforeText(period)}` : null].filter(Boolean).join(' · '),
      link: (label, className) => (
        <AnalyticsLink search={analyticsLinkOf({ tip: 'directe', furnizor: cui, period, dupa: 'inregistrari' })} hint={t`achizițiile directe de la firmă din perioadă, în analiză`} kind="figure-direct" className={className}>
          {label}
        </AnalyticsLink>
      ),
      arrow: true,
    })
  }
  if (view.contracts.count > 0) {
    const { contracts } = view
    facts.push({
      key: 'contracts',
      value: contracts.count,
      digits: 0,
      label: t`Contracte câștigate, ${year}`,
      note: contracts.together > 0 ? (scanIsWhole(view) ? t`${contracts.together} în asociere` : t`cel puțin ${contracts.together} în asociere`) : t`${contracts.valued} cu valoare publicată`,
      link: (label, className) => (
        <AnalyticsLink search={analyticsLinkOf({ tip: 'contracte', furnizor: cui, period, dupa: 'inregistrari' })} hint={t`contractele câștigate de firmă în perioadă, în analiză; acordurile-cadru sunt numărate separat acolo`} kind="figure-contracts" className={className}>
          {label}
        </AnalyticsLink>
      ),
      arrow: true,
    })
  }
  const contractRanking = contractClients(view)
  // Past the ranking's hundred the count is a floor: the head says „peste", a figure would not.
  if (view.direct.clients && !view.direct.clientsAtLeast) {
    facts.push({
      key: 'clients',
      value: view.direct.clients,
      digits: 0,
      label: t`Instituții cliente`,
      note: t`achiziții directe, ${year}`,
      link: (label, className) => (
        <AnalyticsLink search={analyticsLinkOf({ tip: 'directe', furnizor: cui, period, dupa: 'institutie' })} hint={t`instituțiile care au cumpărat direct de la firmă, în analiză`} kind="figure-buyers" className={className}>
          {label}
        </AnalyticsLink>
      ),
      arrow: true,
    })
  } else if (!view.direct.clients && view.contracts.complete && view.contracts.buyers > 0) {
    facts.push({ key: 'clients', value: view.contracts.buyers, digits: 0, label: t`Instituții cliente`, note: t`contracte, ${year}`, link: toBand('clienti') })
  }
  const top = view.directClients.rows[0]
  const topContract = contractRanking.rows[0]
  if (view.directClients.rankedBy === 'value' && top?.share != null && view.directClients.rows.length > 1) {
    facts.push({ key: 'top', value: Math.round(top.share * 100), digits: 0, unit: '%', label: t`De la primul client`, note: clientName(view, top.cui), link: toBand('clienti') })
  } else if (!view.direct.clients && view.contracts.complete && contractRanking.rows.length > 1 && topContract?.share != null) {
    facts.push({ key: 'top', value: Math.round(topContract.share * 100), digits: 0, unit: '%', label: t`Contracte de la primul client`, note: clientName(view, topContract.cui), link: toBand('clienti') })
  }
  return facts
}

// ──────────────────────────────────────────────────────────── the page ──

export interface ProtoDesign {
  /** `compact`: the company profile's head, the years as the first band. `grafic`: the years chart beside the name, as today. */
  readonly head: 'compact' | 'grafic'
  readonly clients: ClientsLayout
}

export function SupplierProfileProto({ head, clients }: ProtoDesign) {
  const state = useProtoState()
  const { cui, choice, patch } = state
  const profileQuery = useProcurementSupplier(cui, choice)
  const directQuery = useProcurementSupplierDirect(cui, choice)
  const read = profileQuery.data
  const settled = read !== undefined && !profileQuery.isPlaceholderData
  // The contract awards, read in the browser only, for the profile shown — its own resolved window.
  const awardsRequest = read && settled ? supplierAwardsRequestOf(read) : null
  const awardsQuery = useProcurementSupplierAwards(awardsRequest)
  const awardsState: SupplierAwardsState =
    settled && awardsRequest === null
      ? { status: 'failed' }
      : awardsQuery.isError
        ? { status: awardsQuery.error instanceof CaRecordsOffError ? 'off' : 'failed' }
        : awardsQuery.data === undefined
          ? { status: 'pending' }
          : awardsQuery.data.kind === 'missing'
            ? { status: 'missing' }
            : { status: 'ready', awards: awardsQuery.data.awards }
  // The prototype's own reads: for the settled profile's own period, and never for a withheld code (D6).
  const extras = read && settled && !read.withheld ? { cui, period: read.period, latest: read.latest } : null
  const timelineQuery = useSupplierTimeline(extras)
  const fellBack = settled && choice === RECENT && read.period.kind !== 'recent'
  const directShown = settled && !fellBack && answersChoice(read.period, choice) ? directQuery.data : undefined
  const onChoice = (next: PeriodChoice) => patch({ year: next === RECENT ? undefined : next })

  return (
    <div className="relative w-full overflow-x-clip bg-background [font-feature-settings:'ss03']">
      <FirmSwitch cui={cui} patch={patch} />
      {read ? (
        <Body
          design={{ head, clients }}
          state={state}
          view={supplierView(read, awardsState)}
          busy={profileQuery.isPlaceholderData}
          fellBack={fellBack}
          onChoice={onChoice}
          direct={{ data: directShown, isError: directQuery.isError, retry: () => void directQuery.refetch() }}
          timeline={{ data: timelineQuery.data, isError: timelineQuery.isError, retry: () => void timelineQuery.refetch() }}
        />
      ) : (
        <>
          <ProtoHeadPending cui={cui} choice={choice} onChoice={onChoice}>
            {profileQuery.isError ? (
              <div className="mt-8">
                <HubLoadError onRetry={() => void profileQuery.refetch()} />
              </div>
            ) : null}
          </ProtoHeadPending>
          {profileQuery.isError ? null : (
            <RuledFrame className="py-14">
              <HubPending rows={8} />
            </RuledFrame>
          )}
        </>
      )}
    </div>
  )
}

interface Read<T> {
  readonly data: T | undefined
  readonly isError: boolean
  readonly retry: () => void
}

function Body({
  design,
  state,
  view,
  busy,
  fellBack,
  onChoice,
  direct,
  timeline,
}: {
  readonly design: ProtoDesign
  readonly state: ProtoState
  readonly view: SupplierView
  readonly busy: boolean
  readonly fellBack: boolean
  readonly onChoice: (choice: PeriodChoice) => void
  readonly direct: Parameters<typeof LargestBand>[0]['direct']
  readonly timeline: Read<NonNullable<ReturnType<typeof useSupplierTimeline>['data']>>
}) {
  const { i18n } = useLingui()
  const { patch } = state
  const withheld = view.withheld === true
  const empty = isEmptyYear(view)
  const anyRecord = hasAnyRecord(view)
  const hasDirect = (view.direct.count ?? 0) > 0
  const facts = withheld ? [] : supplierFacts(view)
  // Each band's default follows the period: a choice equal to it stays out of the address, and a period with one population ignores it.
  const whatDefault: ProcurementSupplierGrain = hasDirect ? 'directe' : 'contracte'
  const largestDefault: ProcurementSupplierGrain = view.contracts.count > 0 || !hasDirect ? 'contracte' : 'directe'
  const both = hasDirect && view.contracts.count > 0
  const firmLabel = view.company ? t`Firma` : t`Despre date`
  const chartInHead = design.head === 'grafic'
  const sections: HomeSection[] = withheld
    ? []
    : [
        ...(anyRecord ? [{ id: 'vanzari', label: t`Vânzări`, icon: ChartColumn }] : []),
        ...(empty
          ? []
          : [
              { id: 'clienti', label: t`Clienți`, icon: Landmark },
              { id: 'cum', label: t`Cum vinde`, icon: Gavel },
              { id: 'ce', label: t`Ce vinde`, icon: Package },
              { id: 'unde', label: t`Unde`, icon: MapPin },
              ...(view.contracts.together > 0 ? [{ id: 'cu-cine', label: t`Cu cine`, icon: Handshake }] : []),
              { id: 'cele-mai-mari', label: t`Cele mai mari`, icon: ListOrdered },
            ]),
        { id: 'firma', label: firmLabel, icon: Building2 },
      ]
  const salesMode: SalesView = chartInHead ? 'luni' : state.sales
  const pickedYear = periodYear(view.period)
  const salesHasMonths = view.directYears.some((point) => (point.value ?? 0) > 0 || (point.count ?? 0) > 0)

  return (
    <>
      <ProtoHead
        profile={view}
        choice={state.choice}
        onChoice={onChoice}
        aside={
          chartInHead && anyRecord && !withheld ? (
            <ProfileYearsChart
              directYears={view.directYears}
              contractYears={view.contractYears}
              year={periodYear(view.period)}
              latest={view.latest}
              partYear={view.partYear}
              cutoff={view.cutoff}
              contractLabel={t`Contracte câștigate`}
              readout={{ label: t`Ultimele 12 luni`, value: view.direct.value, count: view.direct.count, contracts: view.contracts.count }}
              onYear={onChoice}
            />
          ) : null
        }
      />
      {sections.length > 1 ? <HomeSectionNav title={view.name} sections={sections} numbered={false} /> : null}
      <div aria-busy={busy} className={cn('transition-opacity duration-300 motion-reduce:transition-none', busy && 'opacity-50')}>
        {fellBack ? <ProfileFallbackNotice year={view.period.year} /> : null}
        {facts.length > 0 ? (
          <section className="border-b bg-muted/20" aria-label={t`Cifre-cheie`}>
            <RuledFrame>
              <HubFiguresBand facts={facts} locale={i18n.locale === 'en' ? 'en' : 'ro'} plain arrow="down" />
            </RuledFrame>
          </section>
        ) : null}
        {withheld ? (
          <section className="border-b">
            <RuledFrame className="py-12">
              <p className={EMPTY_CLASS}>
                <Trans>Vânzările acestui furnizor nu sunt afișate.</Trans>
              </p>
            </RuledFrame>
          </section>
        ) : (
          <>
            {anyRecord && !(chartInHead && !salesHasMonths) ? (
              <Band
                id="vanzari"
                title={chartInHead ? <Trans>Când vinde, lună de lună</Trans> : <Trans>Vânzările către stat, an de an</Trans>}
                aside={!chartInHead && salesHasMonths ? <SalesToggle value={state.sales} onChange={(value) => patch({ timp: value === 'ani' ? undefined : value })} /> : null}
                analysis={
                  (view.direct.count ?? 0) > 0 || view.directYears.some((point) => (point.count ?? 0) > 0)
                    ? pickedYear !== null
                      ? { search: analyticsLinkOf({ tip: 'directe', furnizor: view.cui, period: view.period, dupa: 'luna' }), hint: t`achizițiile directe de la firmă din ${pickedYear}, lună de lună, în analiză`, kind: 'band-sales-year' }
                      : { search: analyticsLinkOf({ tip: 'directe', furnizor: view.cui, period: comparableYears(view.cutoff.direct), dupa: salesMode === 'luni' ? 'luna' : 'an' }), hint: t`achizițiile directe de la firmă din ${DIRECT_COMPARABLE_FROM} încoace, în analiză`, kind: 'band-sales' }
                    : undefined
                }
                note={
                  <>
                    <p>
                      <Trans>Achizițiile directe sunt în lei, fără TVA, și se compară între ani din {DIRECT_COMPARABLE_FROM}. Contractele sunt numărate, nu adunate în lei: valoarea lor e atribuită, nu plătită.</Trans>
                    </p>
                    <p>
                      {view.awardsFloor ? (
                        <Trans>Contractele sunt publicate din {view.awardsFloor.slice(0, 4)}; un an fără ele e necunoscut, nu gol. Anul în curs merge până la ultima lună completă din SEAP.</Trans>
                      ) : (
                        <Trans>Un an ale cărui contracte nu sunt publicate e necunoscut, nu gol. Anul în curs merge până la ultima lună completă din SEAP.</Trans>
                      )}
                    </p>
                  </>
                }
              >
                <SalesFigure view={view} timeline={timeline.data} mode={salesMode} onChoice={onChoice} />
              </Band>
            ) : null}
            {empty ? (
              <EmptyPeriod view={view} onChoice={onChoice} />
            ) : (
              <>
                <ClientsBand view={view} timeline={timeline.data} layout={design.clients} />
                <HowBand view={view} timeline={timeline} />
                <WhatBand view={view} choice={both ? (state.ce ?? whatDefault) : whatDefault} onChoice={(next) => patch({ ce: next === whatDefault ? undefined : next })} />
                <WhereBand view={view} />
                {view.contracts.together > 0 ? <PartnersBand view={view} /> : null}
                <LargestBand view={view} direct={direct} choice={both ? (state.mari ?? largestDefault) : largestDefault} onChoice={(next) => patch({ mari: next === largestDefault ? undefined : next })} />
              </>
            )}
          </>
        )}
        <FirmBand view={view} />
      </div>
    </>
  )
}

/** A period with no sale: said once, with the way to the newest year that has them. */
function EmptyPeriod({ view, onChoice }: { readonly view: SupplierView; readonly onChoice: (choice: PeriodChoice) => void }) {
  const period = periodText(view.period)
  const other = newestYearWithRecords(periodYear(view.period), view.directYears, view.contractYears)
  return (
    <section className="border-b" aria-labelledby="supplier-proto-empty-title">
      <RuledFrame className="py-12 sm:py-16">
        <h2 id="supplier-proto-empty-title" className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
          {hasAnyRecord(view) || !contractHistoryWhole(view) ? <Trans>Nicio vânzare către stat în {period}</Trans> : <Trans>Nicio vânzare către stat în SEAP</Trans>}
        </h2>
        <p className="mt-3 max-w-[60ch] text-base leading-relaxed text-muted-foreground">
          {other ? (
            <button type="button" onClick={() => onChoice(other)} className="inline-flex min-h-11 items-center font-medium text-foreground underline underline-offset-4 sm:min-h-0">
              <Trans>Vezi {other}</Trans>
            </button>
          ) : (
            <Trans>SEAP nu are achiziții directe cu acest cod fiscal drept furnizor din {DIRECT_COMPARABLE_FROM} încoace.</Trans>
          )}
        </p>
      </RuledFrame>
    </section>
  )
}

// ──────────────────────────────────────────────────────── the variants ──

/** The proposed page. */
export function SupplierProfilePrincipal() {
  return <SupplierProfileProto head="compact" clients="randuri" />
}

/** The same page with the years chart beside the name, as the page has it today; the first band is then the months alone. */
export function SupplierProfileHeadChart() {
  return <SupplierProfileProto head="grafic" clients="randuri" />
}

/** The same page with the largest clients as a mirror: the firm's side and the institution's side on one percent scale. */
export function SupplierProfileClientsMirror() {
  return <SupplierProfileProto head="compact" clients="oglinda" />
}
