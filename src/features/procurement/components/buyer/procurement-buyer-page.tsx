import { useEffect, useRef, type ReactNode } from 'react'
import { Link, useNavigate } from '@tanstack/react-router'
import { t } from '@lingui/core/macro'
import { Trans, useLingui } from '@lingui/react/macro'
import { Building2, ChartColumn, FileText, Gavel, Landmark, ListOrdered, Package } from 'lucide-react'
import { RevealStyles, useRevealOnView } from '@/components/landing-skin/reveal'
import { RuledFrame } from '@/components/landing-skin/ruled-frame'
import { TooltipProvider } from '@/components/ui/tooltip'
import { SmearFilters, countUpWithin, stopCounting } from '@/features/landing/components/count-up'
import { HubLoadError, HubPending } from '@/features/statistics/components/hub/hub-chrome'
import { HubFiguresBand, type HubFact } from '@/features/statistics/components/hub/hub-figures'
import { useClientDocumentTitle } from '@/hooks/use-client-document-title'
import { useWarmRouteCode } from '@/hooks/use-warm-route-code'
import { useLinkLanguage } from '@/lib/hooks/use-link-language'
import { cn } from '@/lib/utils'
import type { ProcurementBuyerGrain, ProcurementBuyerSearch } from '@/schemas/procurement-buyer'
import { useProcurementBuyer, useProcurementBuyerDirectCategories, useProcurementBuyerRecords } from '../../hooks/use-procurement-buyer'
import { institutionLinkOf, supplierRowName } from '../../lib/buyer-links'
import { hasAnyRecord, isEmptyYear, perResident, type BuyerProfile, type BuyerRecords } from '../../lib/buyer-model'
import { awardsNote, changeText, concentrationOf, decemberLede, directFromText, frameworksCount, yearsLede } from '../../lib/buyer-text'
import { isCaWinnerCode } from '../../lib/contract-award-model'
import { directPurchasesCount, monthText } from '../../lib/home-format'
import type { HomeSection } from '../../lib/home-links'
import { DIRECT_COMPARABLE_FROM } from '../../lib/home-model'
import { buildInstitutionDocumentTitle } from '../../lib/procurement-page-titles'
import { newestYearWithRecords } from '../../lib/profile-model'
import { RECENT, isPartYear, periodYear, type PeriodChoice } from '../../lib/profile-period'
import { periodBeforeText, periodText } from '../../lib/profile-period-text'
import { comparableYears } from '../../lib/supplier-links'
import { HomeBand } from '../home/home-chrome'
import { HomeSectionNav } from '../home/home-section-nav'
import { ProfileFallbackNotice } from '../profile/profile-fallback-notice'
import { moneyFact } from '../profile/profile-facts'
import { TimeToggle } from '../profile/profile-time-charts'
import { AnalyticsLink } from '../supplier/supplier-parts'
import { OldPortalNote } from '../profile/old-portal-note'
import { BuyerAwardsBand } from './buyer-awards-band'
import { AboutBand, HowBand, InstitutionBand, LargestDirectBand, WhatBand, WhoBand, type ReadState } from './buyer-bands'
import { BuyerHead, BuyerHeadPending } from './buyer-head'
import { BuyerTimeFigure } from './buyer-time'

/**
 * `/procurement/institutions/$cui` — one institution's purchases, in the
 * supplier page's design with the roles swapped (promoted from the
 * `/development` prototype procurement/institution-profile, owner's approval
 * of 1 December 2026): a compact head with one sentence, the pinned icon bar,
 * the figures, then one unnumbered band per question — its purchases year by
 * year and month by month, from whom, how, what, the contract awards, its
 * largest direct purchases — and the institution last. Every caveat sits
 * behind one marker beside its band's title; every chart mark has a tooltip on
 * hover, focus and tap.
 *
 * Every figure and sentence is computed from the read, so the page holds for
 * a commune, a county hospital, a national road company or a state regie.
 * The profile and the largest direct purchases are read on the server and
 * seed the page's queries; the contract awards and the direct purchases by
 * category are read in the browser. Picking another period keeps the one
 * shown until the new one arrives.
 */

export interface ProcurementBuyerInitialData {
  /** The disclosure publication a server render was read under (D6); null: unknown, kept nowhere. Absent: not a server render. */
  readonly disclosure?: string | null
  /** What the page describes — the last twelve months, or a year: the loader's, so the server and the browser agree. */
  readonly choice: PeriodChoice
  readonly profile?: BuyerProfile
  /** The buyer's name, from a server render whose profile could not be read. */
  readonly name?: string
  readonly records?: BuyerRecords
}

function startArrivalEffects(block: Element, delay: number) {
  countUpWithin(block, delay)
}

/**
 * Up to four figures: the period's direct purchases and contract awards, the suppliers, and one weight — per resident
 * for a town hall, else the first supplier's share of the direct-purchase money as the API serves it (owner). The first
 * three open the analysis on their own question. No share of the county: the API serves none.
 */
function institutionFacts(profile: BuyerProfile): HubFact[] {
  const { identity, period } = profile
  const cui = identity.cui
  const year = periodText(period)
  const toBand = (id: string) => (label: ReactNode, className: string) => (
    <a href={`#${id}`} className={className}>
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
      label: t`Achiziții directe, ${year}`,
      note: [profile.direct.count !== null ? directPurchasesCount(profile.direct.count) : null, change ? t`${change} față de ${periodBeforeText(period)}` : null].filter(Boolean).join(' · '),
      link: (label, className) => (
        <AnalyticsLink search={institutionLinkOf(cui, { tip: 'directe', period, dupa: 'inregistrari' })} hint={t`achizițiile directe ale instituției din perioadă, în analiză`} kind="figure-direct" className={className}>
          {label}
        </AnalyticsLink>
      ),
      arrow: true,
    })
  }
  if (profile.awards.count !== null && profile.awards.count > 0) {
    const frameworks = profile.frameworks ?? 0
    const signed = frameworksCount(frameworks)
    facts.push({
      key: 'awards',
      value: profile.awards.count,
      digits: 0,
      label: t`Contracte atribuite, ${year}`,
      // The framework agreements beside them: the contracts' list below counts both. Their count unread, it says they are not in this one.
      note: [awardsNote(profile), profile.frameworks === null ? t`fără acordurile-cadru` : frameworks > 0 ? t`plus ${signed}` : null].filter(Boolean).join(' · '),
      link: (label, className) => (
        <AnalyticsLink
          search={institutionLinkOf(cui, { tip: 'contracte', period, dupa: 'inregistrari' })}
          hint={t`contractele atribuite de instituție în perioadă, în analiză; acordurile-cadru sunt numărate separat acolo`}
          kind="figure-contracts"
          className={className}
        >
          {label}
        </AnalyticsLink>
      ),
      arrow: true,
    })
  }
  if (profile.direct.suppliers !== null && profile.direct.suppliers > 0) {
    facts.push({
      key: 'firms',
      value: profile.direct.suppliers,
      digits: 0,
      label: t`Furnizori, achiziții directe`,
      note: year,
      link: (label, className) => (
        <AnalyticsLink search={institutionLinkOf(cui, { tip: 'directe', period, dupa: 'firma' })} hint={t`firmele de la care instituția a cumpărat direct în perioadă, în analiză`} kind="figure-firms" className={className}>
          {label}
        </AnalyticsLink>
      ),
      arrow: true,
    })
  }
  const rate = perResident(profile)
  // The first supplier only while the ranking's first bucket is one supplier: a reserved group is many, not „the first".
  const first = concentrationOf(profile)?.first ?? null
  const top = first !== null ? profile.directSuppliers?.rows[0] : undefined
  if (rate !== null && identity.population) {
    facts.push({
      key: 'resident',
      value: Math.round(rate),
      digits: 0,
      unit: 'lei',
      label: t`Pe locuitor`,
      // Months of the year in progress over a whole year's residents: said, so it does not read as a year's.
      note: isPartYear(period) && period.through ? t`achiziții directe, până în ${monthText(period.through)}` : t`achiziții directe, ${year}`,
      link: toBand('despre'),
    })
  } else if (first !== null && top) {
    facts.push({
      key: 'top',
      value: Math.round(first * 100),
      digits: 0,
      unit: '%',
      label: t`La primul furnizor`,
      note: supplierRowName('direct', { key: top.cui, displayKind: top.displayKind ?? null, displayName: top.displayName ?? null }),
      link: toBand('de-la-cine'),
    })
  }
  return facts
}

export function ProcurementBuyerPage({ cui, search, initial }: { readonly cui: string; readonly search: ProcurementBuyerSearch; readonly initial: ProcurementBuyerInitialData }) {
  // The rows open firms' pages: have that route's code before the tap.
  useWarmRouteCode('/procurement/suppliers/$cui')
  const navigate = useNavigate({ from: '/procurement/institutions/$cui' })
  const rootRef = useRef<HTMLDivElement>(null)
  const { choice } = initial
  const profileQuery = useProcurementBuyer(cui, choice, initial.profile)
  const recordsQuery = useProcurementBuyerRecords(cui, choice, initial.records)
  const profile = profileQuery.data
  // The last twelve months could not be told when the profile was read: it shows the last complete year, and says so. The records,
  // read for the period asked, never fall back — they wait; once they land, the cutoff reads again, and so is the profile.
  const fellBack = profile !== undefined && !profileQuery.isPlaceholderData && choice === RECENT && profile.period.kind !== 'recent'
  const { refetch: refetchProfile } = profileQuery
  useEffect(() => {
    if (fellBack && recordsQuery.dataUpdatedAt > profileQuery.dataUpdatedAt) void refetchProfile()
  }, [fellBack, recordsQuery.dataUpdatedAt, profileQuery.dataUpdatedAt, refetchProfile])
  // A seed a late or failed read left partial is read again once, when the page mounts: the cache's seed rule
  // (`DA_QUERY_CACHE`) spares a mount its read, which is right for a whole seed only.
  const partialSeed = useRef(initial.profile?.partial === true)
  useEffect(() => {
    if (!partialSeed.current) return
    partialSeed.current = false
    void refetchProfile()
  }, [refetchProfile])
  // A client-side navigation mounts on skeletons: the blocks arrive, and count up, with the read.
  useRevealOnView(rootRef, startArrivalEffects, profile !== undefined)
  // The count-up driver is module state: an unmount mid-flight would leave it ticking.
  useEffect(() => () => stopCounting(), [])
  // The route `head` names the buyer on the server path only; a client-side navigation lands with its CUI.
  const named = profile ? (profile.identity.name !== cui ? profile.identity.name : null) : (initial.name ?? null)
  const { i18n } = useLingui()
  useClientDocumentTitle(buildInstitutionDocumentTitle(i18n, { cui, authorityName: named }))

  const choose = (patch: Partial<ProcurementBuyerSearch>) => void navigate({ search: (previous) => ({ ...previous, ...patch }), replace: true, resetScroll: false })
  // The last twelve months are the default: they stay out of the URL; a year picked is written.
  // Another period starts its contracts' list on the first page.
  const onChoice = (next: PeriodChoice) => choose({ year: next === RECENT ? undefined : next, pagina: undefined })

  return (
    <div ref={rootRef} className="relative w-full overflow-x-clip bg-background">
      <RevealStyles />
      <SmearFilters />
      {profile ? (
        <BuyerBody
          profile={profile}
          choice={choice}
          busy={profileQuery.isPlaceholderData}
          records={{
            data: fellBack ? undefined : recordsQuery.data,
            isError: recordsQuery.isError,
            retry: () => void recordsQuery.refetch(),
          }}
          fellBack={fellBack}
          search={search}
          choose={choose}
          onChoice={onChoice}
        />
      ) : (
        <>
          <BuyerHeadPending cui={cui} choice={choice} onChoice={onChoice}>
            {profileQuery.isError ? (
              <div className="mt-8">
                <HubLoadError onRetry={() => void profileQuery.refetch()} />
              </div>
            ) : null}
          </BuyerHeadPending>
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

function BuyerBody({
  profile,
  choice,
  busy,
  records,
  search,
  choose,
  onChoice,
  fellBack,
}: {
  readonly profile: BuyerProfile
  /** The period asked for: the dropdown shows it at once. */
  readonly choice: PeriodChoice
  /** Another period is on its way; the one shown stays until it lands. */
  readonly busy: boolean
  readonly records: ReadState<BuyerRecords>
  readonly search: ProcurementBuyerSearch
  readonly choose: (patch: Partial<ProcurementBuyerSearch>) => void
  readonly onChoice: (choice: PeriodChoice) => void
  /** The last twelve months could not be told: the page shows the last complete year. */
  readonly fellBack: boolean
}) {
  const { i18n } = useLingui()
  const cui = profile.identity.cui
  const facts = institutionFacts(profile)
  const empty = isEmptyYear(profile)
  const anyRecord = hasAnyRecord(profile)
  const hasDirectYears = profile.directYears.some((point) => (point.value ?? 0) > 0 || (point.count ?? 0) > 0)
  const timeMode = hasDirectYears ? (search.timp ?? 'ani') : 'ani'
  // The band's default follows the period: a choice equal to it stays out of the URL, and a period with one population ignores it.
  const hasDirect = (profile.direct.count ?? 0) > 0
  const hasAwards = (profile.awards.count ?? 0) > 0
  const whatDefault: ProcurementBuyerGrain = !hasDirect && hasAwards ? 'contracte' : 'directe'
  const whatBoth = hasDirect && hasAwards
  const what = whatBoth ? (search.ce ?? whatDefault) : whatDefault
  // Read for the profile shown once its band shows them: the profile neither waits for them nor fails with them.
  const directCategories = useProcurementBuyerDirectCategories(cui, profile.period, !empty && what === 'directe' && profile.directPublished)
  const pickedYear = periodYear(profile.period)
  const sections: HomeSection[] = [
    ...(anyRecord ? [{ id: 'ani', label: t`An de an`, icon: ChartColumn }] : []),
    ...(empty
      ? []
      : [
          { id: 'de-la-cine', label: t`De la cine`, icon: Building2 },
          { id: 'cum', label: t`Cum cumpără`, icon: Gavel },
          { id: 'ce', label: t`Ce cumpără`, icon: Package },
          { id: 'contracte', label: t`Contracte`, icon: FileText },
          // A year before 2018 has no published direct purchase: no band of the largest ones.
          ...(profile.directPublished ? [{ id: 'cele-mai-mari', label: t`Cele mai mari`, icon: ListOrdered }] : []),
        ]),
    { id: 'despre', label: t`Instituția`, icon: Landmark },
  ]

  return (
    <>
      <BuyerHead profile={profile} choice={choice} onChoice={onChoice} />
      {sections.length > 1 ? <HomeSectionNav title={profile.identity.name} sections={sections} numbered={false} /> : null}
      {/* The charts' marks say their figures in tooltips, at once and one at a time. */}
      <TooltipProvider delayDuration={0} disableHoverableContent>
        <div aria-busy={busy} className={cn('transition-opacity duration-300 motion-reduce:transition-none', busy && 'opacity-50')}>
          {fellBack ? <ProfileFallbackNotice year={profile.period.year} /> : null}
          {facts.length > 0 ? (
            <section className="border-b" aria-label={t`Cifre-cheie`}>
              <RuledFrame>
                <HubFiguresBand facts={facts} locale={i18n.locale === 'en' ? 'en' : 'ro'} plain arrow="down" />
                {(profile.direct.count ?? 0) > 0 ? <OldPortalNote from={profile.period.from} to={profile.period.through ?? String(profile.period.year)} className="pt-2 pb-6" /> : null}
              </RuledFrame>
            </section>
          ) : null}
          {anyRecord ? (
            <InstitutionBand
              id="ani"
              title={<Trans>Achizițiile, an de an</Trans>}
              // The page's own tested sentences: a change of half or more over the years, and December's weight in the period.
              lede={[yearsLede(profile), decemberLede(profile)].filter(Boolean).join(' ') || null}
              aside={hasDirectYears ? <TimeToggle value={timeMode} onChange={(value) => choose({ timp: value === 'ani' ? undefined : value })} /> : null}
              analysis={
                hasDirectYears
                  ? pickedYear !== null && pickedYear >= DIRECT_COMPARABLE_FROM
                    ? {
                        search: institutionLinkOf(cui, { tip: 'directe', period: profile.period, dupa: 'luna' }),
                        hint: t`achizițiile directe ale instituției din ${pickedYear}, lună de lună, în analiză`,
                        kind: 'band-years-year',
                      }
                    : {
                        search: institutionLinkOf(cui, { tip: 'directe', period: comparableYears(profile.cutoff.direct), dupa: timeMode === 'luni' ? 'luna' : 'an' }),
                        hint: t`achizițiile directe ale instituției din ${DIRECT_COMPARABLE_FROM} încoace, în analiză`,
                        kind: 'band-years',
                      }
                  : undefined
              }
              note={
                <>
                  <p>
                    <Trans>
                      Achizițiile directe sunt în lei, fără TVA, și sunt publicate din {DIRECT_COMPARABLE_FROM}: un an dinainte e necunoscut, nu gol. Contractele sunt numărate, nu adunate în
                      lei: valoarea lor e atribuită, nu plătită.
                    </Trans>
                  </p>
                  <p>
                    <Trans>Anul incomplet merge până la ultima lună cu destule date în SEAP. Sumele sunt în lei ai fiecărui an, fără inflație.</Trans>
                  </p>
                </>
              }
            >
              <BuyerTimeFigure profile={profile} mode={timeMode} onChoice={onChoice} />
            </InstitutionBand>
          ) : null}
          {empty ? (
            <EmptyYearBand profile={profile} />
          ) : (
            <>
              <WhoBand profile={profile} />
              <HowBand profile={profile} />
              <WhatBand
                profile={profile}
                direct={{ data: directCategories.data, isError: directCategories.isError, retry: () => void directCategories.refetch() }}
                choice={what}
                both={whatBoth}
                onChoice={(next) => choose({ ce: next === whatDefault ? undefined : next })}
              />
              {/* The contract awards from the API's floor, every winner named as served; its one pager (`Pager`) pages the list. */}
              <BuyerAwardsBand
                profile={profile}
                order={search.ordine ?? 'noi'}
                page={search.pagina ?? 1}
                onOrder={(order) => choose({ ordine: order === 'noi' ? undefined : order, pagina: undefined })}
                onPage={(page) => choose({ pagina: page === 1 ? undefined : page })}
              />
              {profile.directPublished ? <LargestDirectBand profile={profile} records={records} /> : null}
            </>
          )}
          <AboutBand profile={profile} />
        </div>
      </TooltipProvider>
    </>
  )
}

/** A period with no record — often the year in progress, early on: said once, with the way to the newest year that has them. */
function EmptyYearBand({ profile }: { readonly profile: BuyerProfile }) {
  const language = useLinkLanguage()
  const anyYear = hasAnyRecord(profile)
  const other = newestYearWithRecords(periodYear(profile.period), profile.directYears, profile.awardYears)
  const cui = profile.identity.cui
  return (
    <HomeBand id="an-fara-achizitii" labelledBy="institution-empty-title">
      <h2 id="institution-empty-title" className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
        {!profile.directPublished ? (
          <Trans>Niciun contract atribuit în {periodText(profile.period)}</Trans>
        ) : anyYear ? (
          <Trans>Nicio achiziție în {periodText(profile.period)}</Trans>
        ) : (
          <Trans>Nicio achiziție publicată</Trans>
        )}
      </h2>
      <p className="mt-3 max-w-[60ch] text-base leading-relaxed text-muted-foreground">
        {anyYear || !profile.directPublished ? (
          <>
            {/* A year before 2018 has contract awards only (owner, 1 December 2026): its direct purchases are said unpublished, never none. */}
            {profile.directPublished ? (
              <Trans>SEAP nu are achiziții directe sau contracte ale instituției în {periodText(profile.period)}.</Trans>
            ) : (
              <>
                <Trans>SEAP nu are contracte atribuite ale instituției în {periodText(profile.period)}.</Trans> {directFromText()}
              </>
            )}{' '}
            {other ? (
              <Link to="/procurement/institutions/$cui" params={{ cui }} search={{ year: other, ...language }} className="font-medium text-foreground underline underline-offset-4">
                <Trans>Vezi {other}</Trans>
              </Link>
            ) : (
              <Trans>Alege alt an din meniul de sus.</Trans>
            )}
          </>
        ) : (
          <>
            <Trans>SEAP nu are achiziții directe sau contracte cu acest cod fiscal drept cumpărător din {DIRECT_COMPARABLE_FROM} încoace.</Trans>
            {/* Only a company's or an institution's fiscal code leads to a supplier's page: never a person's. */}
            {isCaWinnerCode(cui) ? (
              <>
                {' '}
                <Link to="/procurement/suppliers/$cui" params={{ cui }} search={language} className="font-medium text-foreground underline underline-offset-4">
                  <Trans>Vezi-l ca furnizor</Trans>
                </Link>
              </>
            ) : null}
          </>
        )}
      </p>
    </HomeBand>
  )
}
