import { useEffect, useRef, type ReactNode } from 'react'
import { Link, useNavigate } from '@tanstack/react-router'
import { Building2, ChartColumn, Gavel, Handshake, Landmark, ListOrdered, MapPin, Package } from 'lucide-react'
import { t } from '@lingui/core/macro'
import { Trans, useLingui } from '@lingui/react/macro'
import { RevealStyles, useRevealOnView } from '@/components/landing-skin/reveal'
import { RuledFrame } from '@/components/landing-skin/ruled-frame'
import { SmearFilters, countUpWithin, stopCounting } from '@/features/landing/components/count-up'
import { CompanyRegistryScopeNotice } from '@/features/private-companies/components/registry/company-registry-notices'
import { CompanyRegistryScopeProvider } from '@/features/private-companies/components/registry/company-registry-scope-provider'
import { useCompanyRegistryScope } from '@/features/private-companies/hooks/use-company-registry-scope'
import { useScopedCompanyRecord } from '@/features/private-companies/hooks/use-scoped-company-record'
import { displayCompanyName } from '@/features/private-companies/lib/company-profile-model'
import type { PrivateCompanyProfile } from '@/schemas/private-company'
import { HubLoadError, HubPending } from '@/features/statistics/components/hub/hub-chrome'
import { HubFiguresBand, type HubFact } from '@/features/statistics/components/hub/hub-figures'
import { useClientDocumentTitle } from '@/hooks/use-client-document-title'
import { useWarmRouteCode } from '@/hooks/use-warm-route-code'
import { TooltipProvider } from '@/components/ui/tooltip'
import { useLinkLanguage } from '@/lib/hooks/use-link-language'
import { cn } from '@/lib/utils'
import type { ProcurementSupplierGrain, ProcurementSupplierSearch } from '@/schemas/procurement-supplier'
import { useProcurementSupplier, useProcurementSupplierAwards, useProcurementSupplierDirect, useProcurementSupplierProcedures } from '../../hooks/use-procurement-supplier'
import { CaRecordsOffError } from '../../api/procurement-contract-award-api'
import { supplierAwardsRequestOf } from '../../api/procurement-supplier-awards'
import { changeText } from '../../lib/buyer-text'
import { directPurchasesCount } from '../../lib/home-format'
import type { HomeSection } from '../../lib/home-links'
import { DIRECT_COMPARABLE_FROM, type RecentRecord } from '../../lib/home-model'
import { buildSupplierDocumentTitle } from '../../lib/procurement-page-titles'
import { newestYearWithRecords } from '../../lib/profile-model'
import { RECENT, answersChoice, periodYear, type PeriodChoice } from '../../lib/profile-period'
import { periodBeforeText, periodText } from '../../lib/profile-period-text'
import { analyticsLinkOf, comparableYears, linkCodeOf } from '../../lib/supplier-links'
import {
  clientName,
  contractClients,
  contractHistoryWhole,
  hasAnyRecord,
  isEmptyYear,
  scanIsWhole,
  supplierView,
  type ProcedureMix,
  type SupplierAwardsState,
  type SupplierNamed,
  type SupplierProfile,
  type SupplierView,
} from '../../lib/supplier-model'
import { HomeBand } from '../home/home-chrome'
import { HomeSectionNav } from '../home/home-section-nav'
import { ProfileFallbackNotice } from '../profile/profile-fallback-notice'
import { moneyFact } from '../profile/profile-facts'
import { OldPortalNote } from '../profile/old-portal-note'
import { SupplierFirmBand, SupplierHowBand, SupplierLargestBand, SupplierPartnersBand, SupplierWhatBand, SupplierWhereBand } from './supplier-bands'
import { SupplierClientsBand } from './supplier-clients'
import { SupplierHead, SupplierHeadPending } from './supplier-head'
import { AnalyticsLink, Band } from './supplier-parts'
import { SalesFigure, SalesToggle } from './supplier-sales'

/**
 * `/procurement/suppliers/$cui` — one firm as the state's supplier, in the
 * company profile's and the national budget pages' language (promoted from
 * the `/development` prototype procurement/supplier-profile, 1 December
 * 2026). A head in the company profile's own words says what the firm is and
 * what it sold in the period, its figures links into the analysis; the
 * figures band; then one band per question — its sales over the years, who
 * buys from it and what it is to them, how it gets its contracts, what it
 * sells, where its buyers are, with whom it wins, the largest records — and
 * the firm last.
 *
 * Every figure and sentence is computed from the read. The profile and the
 * period's largest direct purchases are read on the server and seed the
 * queries; the contract awards and their procedures are read in the browser
 * only. Picking another period keeps the one shown until the new one arrives.
 */

export interface ProcurementSupplierInitialData {
  /** The disclosure publication a server render was read under (D6); null: unknown, kept nowhere. Absent: not a server render. */
  readonly disclosure?: string | null
  /** What the page describes — the last twelve months, or a year: the loader's, so the server and the browser agree. */
  readonly choice: PeriodChoice
  readonly profile?: SupplierProfile
  /** The firm's name, from a server render whose profile could not be read. */
  readonly named?: SupplierNamed
  readonly direct?: readonly RecentRecord[]
  /** A server render's: whether a firm with no direct purchase won a contract award, for the robots line (`procurement-supplier-ssr.ts`). */
  readonly awarded?: boolean
}

function startArrivalEffects(block: Element, delay: number) {
  countUpWithin(block, delay)
}

/**
 * The contract awards' figure's note: how many were won with other winners (a
 * floor unless every award was read), or how many carry a value. Their money
 * is the money build's, in the largest band, never added up here.
 */
function contractsNote(profile: SupplierView): string {
  const { contracts } = profile
  if (contracts.together > 0) return scanIsWhole(profile) ? t`${contracts.together} în asociere` : t`cel puțin ${contracts.together} în asociere`
  return t`${contracts.valued} cu valoare publicată`
}

/** Up to four figures: the period's direct sales and contracts, the institutions, the largest client's share; the first three open the analysis on their question. */
function supplierFacts(profile: SupplierView): HubFact[] {
  const { period } = profile
  const furnizor = linkCodeOf(profile)
  const year = periodText(period)
  const toClients = (label: ReactNode, className: string) => (
    <a href="#clienti" className={className}>
      {label}
    </a>
  )
  const facts: HubFact[] = []
  if (profile.direct.value !== null && (profile.direct.count ?? 0) > 0) {
    // No change for the first year nor for the year in progress (its last months may still be filling).
    const change = profile.directPrev ? changeText(profile.direct.value, profile.directPrev.value) : null
    facts.push({
      key: 'direct',
      ...moneyFact(profile.direct.value),
      label: t`Vânzări directe, ${year}`,
      note: [profile.direct.count !== null ? directPurchasesCount(profile.direct.count) : null, change ? t`${change} față de ${periodBeforeText(period)}` : null]
        .filter(Boolean)
        .join(' · '),
      link: (label, className) => (
        <AnalyticsLink
          search={analyticsLinkOf({ tip: 'directe', furnizor, period, dupa: 'inregistrari' })}
          hint={t`achizițiile directe de la firmă din perioadă, în analiză`}
          kind="figure-direct"
          className={className}
        >
          {label}
        </AnalyticsLink>
      ),
      arrow: true,
    })
  }
  if (profile.contracts.count > 0) {
    facts.push({
      key: 'contracts',
      value: profile.contracts.count,
      digits: 0,
      label: t`Contracte câștigate, ${year}`,
      note: contractsNote(profile),
      link: (label, className) => (
        <AnalyticsLink
          search={analyticsLinkOf({ tip: 'contracte', furnizor, period, dupa: 'inregistrari' })}
          hint={t`contractele câștigate de firmă în perioadă, în analiză; acordurile-cadru sunt numărate separat acolo`}
          kind="figure-contracts"
          className={className}
        >
          {label}
        </AnalyticsLink>
      ),
      arrow: true,
    })
  }
  const contractRanking = contractClients(profile)
  // Past the ranking's hundred the count is a floor: the head says „peste", a figure would not.
  if (profile.direct.clients && !profile.direct.clientsAtLeast) {
    facts.push({
      key: 'clients',
      value: profile.direct.clients,
      digits: 0,
      label: t`Instituții cliente`,
      note: t`achiziții directe, ${year}`,
      link: (label, className) => (
        <AnalyticsLink
          search={analyticsLinkOf({ tip: 'directe', furnizor, period, dupa: 'institutie' })}
          hint={t`instituțiile care au cumpărat direct de la firmă, în analiză`}
          kind="figure-buyers"
          className={className}
        >
          {label}
        </AnalyticsLink>
      ),
      arrow: true,
    })
  } else if (!profile.direct.clients && profile.contracts.complete && profile.contracts.buyers > 0) {
    // Every award read: its buyers are the period's.
    facts.push({ key: 'clients', value: profile.contracts.buyers, digits: 0, label: t`Instituții cliente`, note: t`contracte, ${year}`, link: toClients })
  }
  const top = profile.directClients.rows[0]
  const topContract = contractRanking.rows[0]
  if (profile.directClients.rankedBy === 'value' && top?.share != null && profile.directClients.rows.length > 1) {
    facts.push({ key: 'top', value: Math.round(top.share * 100), digits: 0, unit: '%', label: t`De la primul client`, note: clientName(profile, top.cui), link: toClients })
  } else if (!profile.direct.clients && profile.contracts.complete && contractRanking.rows.length > 1 && topContract?.share != null) {
    facts.push({
      key: 'top',
      value: Math.round(topContract.share * 100),
      digits: 0,
      unit: '%',
      label: t`Contracte de la primul client`,
      note: clientName(profile, topContract.cui),
      link: toClients,
    })
  }
  return facts
}

/**
 * The supplier read with only the company facts the pinned ONRC registry
 * scope allows; SEAP's figures are untouched. A hidden record (no pin yet,
 * the registry moved, is being checked, or cannot be read) leaves the head
 * silent about what the firm is — not even that no company profile is
 * available — and names the firm by its records. A withheld code gets none
 * of it: the code alone, and no way to a company profile.
 */
function withScopedCompany(profile: SupplierProfile, record: PrivateCompanyProfile | null, hidden: boolean): SupplierProfile {
  // A code the API withholds (D6) is named by nothing: no registry record, whoever read it, and no name from its records.
  if (profile.withheld) return { ...profile, registry: null, registryFailed: false, name: profile.cui, names: new Map([...profile.names].filter(([code]) => code !== profile.cui)) }
  if (!hidden && record === profile.registry) return profile
  const byRecords = profile.names.get(profile.cui) ?? profile.cui
  // A record the page's read had, gone now: say nothing of the firm rather than that it has no company profile.
  if (hidden || (record === null && profile.registry !== null)) return { ...profile, registry: null, registryFailed: true, name: byRecords }
  return { ...profile, registry: record, registryFailed: record === null ? profile.registryFailed : false, name: record ? displayCompanyName(record.legalName) : byRecords }
}

/** One registry pin per supplier page: the firm's registry facts are shown only under it. */
export function ProcurementSupplierPage(props: { readonly cui: string; readonly search: ProcurementSupplierSearch; readonly initial: ProcurementSupplierInitialData }) {
  return (
    <CompanyRegistryScopeProvider>
      <ProcurementSupplierPageBody {...props} />
    </CompanyRegistryScopeProvider>
  )
}

function ProcurementSupplierPageBody({
  cui,
  search,
  initial,
}: {
  readonly cui: string
  readonly search: ProcurementSupplierSearch
  readonly initial: ProcurementSupplierInitialData
}) {
  // The rows open institutions' pages: have that route's code before the tap.
  useWarmRouteCode('/procurement/institutions/$cui')
  const navigate = useNavigate({ from: '/procurement/suppliers/$cui' })
  const rootRef = useRef<HTMLDivElement>(null)
  const { choice } = initial
  const profileQuery = useProcurementSupplier(cui, choice, initial.profile)
  const directQuery = useProcurementSupplierDirect(cui, choice, initial.direct)
  const read = profileQuery.data
  // The contract awards, read in the browser only (PROC-KB0Z step 1): the server render carries no winner. They are read for
  // the profile shown — its own resolved window — and only once it is the period asked, so two periods never stand together.
  const awardsRequest = read && !profileQuery.isPlaceholderData ? supplierAwardsRequestOf(read) : null
  const awardsQuery = useProcurementSupplierAwards(awardsRequest)
  // The awards by procedure, beside them and in the browser only; never asked for a code the API answered as withheld.
  const proceduresQuery = useProcurementSupplierProcedures(
    read && !profileQuery.isPlaceholderData && !read.withheld && awardsRequest !== null ? { cui, period: read.period } : null,
  )
  const awardsState: SupplierAwardsState =
    read && !profileQuery.isPlaceholderData && awardsRequest === null
      ? // A year in progress with no cutoff in it: its end is unknown, so its awards cannot be read.
        { status: 'failed' }
      : awardsQuery.isError
        ? { status: awardsQuery.error instanceof CaRecordsOffError ? 'off' : 'failed' }
        : awardsQuery.data === undefined
          ? { status: 'pending' }
          : awardsQuery.data.kind === 'missing'
            ? { status: 'missing' }
            : { status: 'ready', awards: awardsQuery.data.awards }
  // The last twelve months could not be told when the profile was read: it shows the last complete year, and says so. The largest
  // purchases, read for the period asked, never fall back — they wait; once they land, the cutoff reads again, and so is the profile.
  const fellBack = read !== undefined && !profileQuery.isPlaceholderData && choice === RECENT && read.period.kind !== 'recent'
  // The largest purchases stand only under the profile of the period they were read for: never under the previous period's
  // figures while the next one loads, nor under a fallback year.
  const directShown = read !== undefined && !profileQuery.isPlaceholderData && !fellBack && answersChoice(read.period, choice) ? directQuery.data : undefined
  const { refetch: refetchProfile } = profileQuery
  useEffect(() => {
    if (fellBack && directQuery.dataUpdatedAt > profileQuery.dataUpdatedAt) void refetchProfile()
  }, [fellBack, directQuery.dataUpdatedAt, profileQuery.dataUpdatedAt, refetchProfile])
  // A seed a failed follow-up left partial is read again once, when the page mounts: the cache's seed rule (`DA_QUERY_CACHE`)
  // spares a mount its read, which is right for a whole seed only.
  const partialSeed = useRef(initial.profile?.partial === true)
  useEffect(() => {
    if (!partialSeed.current) return
    partialSeed.current = false
    void refetchProfile()
  }, [refetchProfile])
  // The firm's registry facts, under the page's pinned scope: the read's own record when it is current, else the company
  // page's own read (also the head's name while the profile loads); before the pin only the record the server rendered
  // into the document being hydrated; hidden while the registry is checked, when it moved or cannot be read.
  const scope = useCompanyRegistryScope()
  const company = useScopedCompanyRecord(cui, read ? read.registry : undefined, scope)
  const companyHidden = company.status === 'moved' || company.status === 'checking' || company.status === 'unavailable'
  const companyRecord = company.status === 'shown' || company.status === 'document' ? company.record : null
  const profile = read ? withScopedCompany(read, companyRecord, companyHidden) : undefined
  // No registry notice for a withheld code: the page shows nothing of the registry for it.
  const companyNotice = read?.withheld ? null : company.status === 'moved' ? (
    <CompanyRegistryScopeNotice scope={scope} />
  ) : company.status === 'unavailable' ? (
    <p role="status" className="border-l-2 border-amber-500 py-1 pl-3 text-sm leading-relaxed text-foreground" data-testid="supplier-registry-unavailable">
      <Trans>Datele firmei din registrul comerțului nu pot fi citite acum; vânzările către stat de mai jos nu depind de ele.</Trans>
    </p>
  ) : null
  // A client-side navigation mounts on skeletons: the blocks arrive, and count up, with the read.
  useRevealOnView(rootRef, startArrivalEffects, profile !== undefined)
  // The count-up driver is module state: an unmount mid-flight would leave it ticking.
  useEffect(() => () => stopCounting(), [])
  // The route `head` names the firm on the server path only; a client-side navigation lands with its CUI.
  const { i18n } = useLingui()
  useClientDocumentTitle(buildSupplierDocumentTitle(i18n, { cui, supplierName: profile ? (profile.name !== cui ? profile.name : null) : (initial.named?.name ?? null) }))

  const choose = (patch: Partial<ProcurementSupplierSearch>) => void navigate({ search: (previous) => ({ ...previous, ...patch }), replace: true, resetScroll: false })
  // The last twelve months are the default: they stay out of the URL; a year picked is written.
  const onChoice = (next: PeriodChoice) => choose({ year: next === RECENT ? undefined : next })

  return (
    <div ref={rootRef} className="relative w-full overflow-x-clip bg-background">
      <RevealStyles />
      <SmearFilters />
      {profile ? (
        <SupplierBody
          view={supplierView(profile, awardsState)}
          choice={choice}
          busy={profileQuery.isPlaceholderData}
          direct={{ data: directShown, isError: directQuery.isError, retry: () => void directQuery.refetch() }}
          procedures={{ data: proceduresQuery.data, isError: proceduresQuery.isError, retry: () => void proceduresQuery.refetch() }}
          fellBack={fellBack}
          search={search}
          choose={choose}
          onChoice={onChoice}
          notice={companyNotice}
        />
      ) : (
        <>
          <SupplierHeadPending cui={cui} choice={choice} onChoice={onChoice}>
            {companyNotice ? <div className="mt-6 max-w-[60ch]">{companyNotice}</div> : null}
            {profileQuery.isError ? (
              <div className="mt-8">
                <HubLoadError onRetry={() => void profileQuery.refetch()} />
              </div>
            ) : null}
          </SupplierHeadPending>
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

function SupplierBody({
  view,
  choice,
  busy,
  direct,
  procedures,
  search,
  choose,
  onChoice,
  fellBack,
  notice,
}: {
  readonly view: SupplierView
  /** The period asked for: the dropdown shows it at once. */
  readonly choice: PeriodChoice
  /** Another period is on its way; the one shown stays until it lands. */
  readonly busy: boolean
  readonly direct: { readonly data: readonly RecentRecord[] | undefined; readonly isError: boolean; readonly retry: () => void }
  readonly procedures: { readonly data: ProcedureMix | undefined; readonly isError: boolean; readonly retry: () => void }
  readonly search: ProcurementSupplierSearch
  readonly choose: (patch: Partial<ProcurementSupplierSearch>) => void
  readonly onChoice: (choice: PeriodChoice) => void
  /** The last twelve months could not be told: the page shows the last complete year. */
  readonly fellBack: boolean
  /** Why the firm's registry facts are not shown now (the registry moved, or cannot be read); null when they are. */
  readonly notice: ReactNode
}) {
  const { i18n } = useLingui()
  const facts = supplierFacts(view)
  const empty = isEmptyYear(view)
  const hasFirm = view.company !== null
  // Each band's default follows the year: a choice equal to it stays out of the URL, and a year with one population ignores it (its toggle is hidden).
  // A firm with no direct purchase in the period opens on its contract awards, read or not.
  const whatDefault: ProcurementSupplierGrain = (view.direct.count ?? 0) === 0 ? 'contracte' : 'directe'
  const largestDefault: ProcurementSupplierGrain = view.contracts.count > 0 || (view.direct.count ?? 0) === 0 ? 'contracte' : 'directe'
  const whatBoth = (view.direct.count ?? 0) > 0 && view.contracts.count > 0
  // On the awards' count, not on how many carry an amount: awards without one still have their totals and their list.
  const largestBoth = view.contracts.count > 0 && (view.direct.count ?? 0) > 0
  const anyRecord = hasAnyRecord(view)
  const firmLabel = hasFirm ? t`Firma` : t`Despre date`
  const sections: HomeSection[] = [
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
  const salesMode = search.timp ?? 'ani'
  const pickedYear = periodYear(view.period)
  const hasDirectYears = view.directYears.some((point) => (point.value ?? 0) > 0 || (point.count ?? 0) > 0)
  const furnizor = linkCodeOf(view)

  return (
    <>
      <SupplierHead profile={view} choice={choice} onChoice={onChoice} />
      {notice ? (
        <div className="border-b">
          <RuledFrame className="py-4">{notice}</RuledFrame>
        </div>
      ) : null}
      {sections.length > 1 ? <HomeSectionNav title={view.name} sections={sections} numbered={false} /> : null}
      {/* The charts' marks say their figures in tooltips, at once and one at a time. */}
      <TooltipProvider delayDuration={0} disableHoverableContent>
        <div aria-busy={busy} className={cn('transition-opacity duration-300 motion-reduce:transition-none', busy && 'opacity-50')}>
          {fellBack ? <ProfileFallbackNotice year={view.period.year} /> : null}
          {facts.length > 0 ? (
            <section className="border-b" aria-label={t`Cifre-cheie`}>
              <RuledFrame>
                <HubFiguresBand facts={facts} locale={i18n.locale === 'en' ? 'en' : 'ro'} plain arrow="down" />
                {(view.direct.count ?? 0) > 0 ? <OldPortalNote from={view.period.from} to={view.period.through ?? String(view.period.year)} className="pt-2 pb-6" /> : null}
              </RuledFrame>
            </section>
          ) : null}
          {anyRecord ? (
            <Band
              id="vanzari"
              title={<Trans>Vânzările către stat, an de an</Trans>}
              aside={hasDirectYears ? <SalesToggle value={salesMode} onChange={(value) => choose({ timp: value === 'ani' ? undefined : value })} /> : null}
              analysis={
                hasDirectYears
                  ? pickedYear !== null
                    ? {
                        search: analyticsLinkOf({ tip: 'directe', furnizor, period: view.period, dupa: 'luna' }),
                        hint: t`achizițiile directe de la firmă din ${pickedYear}, lună de lună, în analiză`,
                        kind: 'band-sales-year',
                      }
                    : {
                        search: analyticsLinkOf({ tip: 'directe', furnizor, period: comparableYears(view.cutoff.direct), dupa: salesMode === 'luni' ? 'luna' : 'an' }),
                        hint: t`achizițiile directe de la firmă din ${DIRECT_COMPARABLE_FROM} încoace, în analiză`,
                        kind: 'band-sales',
                      }
                  : undefined
              }
              note={
                <>
                  <p>
                    <Trans>
                      Achizițiile directe sunt în lei, fără TVA, și se compară între ani din {DIRECT_COMPARABLE_FROM}. Contractele sunt numărate, nu adunate în lei: valoarea lor e
                      atribuită, nu plătită.
                    </Trans>
                  </p>
                  <p>
                    {view.awardsFloor ? (
                      <Trans>
                        Contractele sunt publicate din {view.awardsFloor.slice(0, 4)}, iar pagina le numără pe cele din anii cei mai noi: un an fără număr e necunoscut, nu gol. Anul
                        incomplet merge până la ultima lună cu destule date în SEAP.
                      </Trans>
                    ) : (
                      <Trans>Un an fără numărul contractelor e necunoscut, nu gol. Anul incomplet merge până la ultima lună cu destule date în SEAP.</Trans>
                    )}
                  </p>
                </>
              }
            >
              <SalesFigure view={view} mode={salesMode} onChoice={onChoice} />
            </Band>
          ) : null}
          {empty ? (
            <EmptyYearBand profile={view} />
          ) : (
            <>
              <SupplierClientsBand view={view} />
              <SupplierHowBand view={view} procedures={procedures} />
              <SupplierWhatBand
                view={view}
                choice={whatBoth ? (search.ce ?? whatDefault) : whatDefault}
                onChoice={(next) => choose({ ce: next === whatDefault ? undefined : next })}
              />
              <SupplierWhereBand view={view} />
              {view.contracts.together > 0 ? <SupplierPartnersBand view={view} /> : null}
              <SupplierLargestBand
                view={view}
                direct={direct}
                choice={largestBoth ? (search.mari ?? largestDefault) : largestDefault}
                onChoice={(next) => choose({ mari: next === largestDefault ? undefined : next })}
              />
            </>
          )}
          <SupplierFirmBand view={view} />
        </div>
      </TooltipProvider>
    </>
  )
}

/** A year with no sale: said once, with the way to the newest year that has them. */
function EmptyYearBand({ profile }: { readonly profile: SupplierView }) {
  const language = useLinkLanguage()
  const anyYear = hasAnyRecord(profile)
  const other = newestYearWithRecords(periodYear(profile.period), profile.directYears, profile.contractYears)
  return (
    <HomeBand id="an-fara-vanzari" labelledBy="supplier-empty-title">
      <h2 id="supplier-empty-title" className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
        {/* All of SEAP only when every year's awards were counted: else the period shown, and nothing said of the rest. */}
        {anyYear || !contractHistoryWhole(profile) ? <Trans>Nicio vânzare către stat în {periodText(profile.period)}</Trans> : <Trans>Nicio vânzare către stat în SEAP</Trans>}
      </h2>
      <p className="mt-3 max-w-[60ch] text-base leading-relaxed text-muted-foreground">
        {anyYear ? (
          <>
            <Trans>SEAP nu are achiziții directe sau contracte ale firmei în {periodText(profile.period)}.</Trans>{' '}
            {other ? (
              <Link to="/procurement/suppliers/$cui" params={{ cui: profile.cui }} search={{ year: other, ...language }} className="font-medium text-foreground underline underline-offset-4">
                <Trans>Vezi {other}</Trans>
              </Link>
            ) : (
              <Trans>Alege alt an din meniul de sus.</Trans>
            )}
          </>
        ) : (
          <>
            {contractHistoryWhole(profile) ? (
              <Trans>SEAP nu are achiziții directe sau contracte cu acest cod fiscal drept furnizor din {DIRECT_COMPARABLE_FROM} încoace.</Trans>
            ) : (
              // Some year's awards were not counted: nothing is said of them.
              <Trans>SEAP nu are achiziții directe cu acest cod fiscal drept furnizor din {DIRECT_COMPARABLE_FROM} încoace.</Trans>
            )}{' '}
            <Link to="/procurement/institutions/$cui" params={{ cui: profile.cui }} search={language} className="font-medium text-foreground underline underline-offset-4">
              <Trans>Vezi-l ca cumpărător</Trans>
            </Link>
          </>
        )}
      </p>
    </HomeBand>
  )
}
