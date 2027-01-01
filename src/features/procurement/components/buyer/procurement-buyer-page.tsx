import { useEffect, useRef } from 'react'
import { Link, useNavigate } from '@tanstack/react-router'
import { t } from '@lingui/core/macro'
import { Trans, useLingui } from '@lingui/react/macro'
import { BookOpen, Building2, ChartColumn, FileText, Package, ReceiptText } from 'lucide-react'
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
import type { ProcurementBuyerSearch } from '@/schemas/procurement-buyer'
import { useProcurementBuyer, useProcurementBuyerRecords } from '../../hooks/use-procurement-buyer'
import { institutionLinkOf, supplierRowName } from '../../lib/buyer-links'
import { hasAnyRecord, isEmptyYear, perResident, type BuyerProfile, type BuyerRecords } from '../../lib/buyer-model'
import { concentrationOf, decemberLede, directFromText, frameworksCount, yearsLede } from '../../lib/buyer-text'
import { isCaWinnerCode } from '../../lib/contract-award-model'
import { directPurchasesCount, monthText } from '../../lib/home-format'
import type { HomeSection } from '../../lib/home-links'
import { DIRECT_COMPARABLE_FROM } from '../../lib/home-model'
import { buildInstitutionDocumentTitle } from '../../lib/procurement-page-titles'
import { newestYearWithRecords } from '../../lib/profile-model'
import { RECENT, answersChoice, isPartYear, periodYear, type PeriodChoice } from '../../lib/profile-period'
import { periodText } from '../../lib/profile-period-text'
import { comparableYears } from '../../lib/supplier-links'
import { HomeBand } from '../home/home-chrome'
import { HomeSectionNav } from '../home/home-section-nav'
import { OldPortalNote } from '../profile/old-portal-note'
import { CategoryBand, LargestDirectBand } from '../profile/profile-bands'
import { moneyFact, shareFact } from '../profile/profile-facts'
import { ProfileFallbackNotice } from '../profile/profile-fallback-notice'
import { TimeToggle } from '../profile/profile-time-charts'
import { toBand } from '../profile/to-band'
import { AboutBand, INSTITUTION_IDS, InstitutionBand, InstitutionContracts, WhoBand } from './buyer-bands'
import { BuyerHead, BuyerHeadPending } from './buyer-head'
import { BuyerTimeFigure } from './buyer-time'

/** The largest direct purchases as read: a failed read leaves the band its retry, never the page. */
interface RecordsRead {
  readonly data: BuyerRecords | undefined
  readonly isError: boolean
  readonly retry: () => void
}

/**
 * `/procurement/institutions/$cui` — one institution's purchases, in the
 * supplier page's design with the roles swapped, in the shorter shape the
 * owner chose on 29 December 2026 (docs/design/procurement/features/profile-pages.md):
 * a compact head with one sentence, the pinned icon bar, the figures, then one
 * band per question — its purchases year by year and month by month, from whom
 * it buys directly, what and from whom, its contracts by notice, its largest
 * direct purchases — and last how to read the figures. Every caveat sits behind
 * one marker beside its band's title; every chart mark has a tooltip on hover,
 * focus and tap.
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
 * Up to four figures, each leading to the band that explains it: the period's direct purchases and contract awards, the
 * suppliers, and one weight — per resident for a town hall, else the first supplier's share of the direct-purchase money
 * as the API serves it (owner). No share of the county: the API serves none.
 */
function institutionFacts(profile: BuyerProfile): HubFact[] {
  const { identity, period } = profile
  const words = periodText(period)
  const facts: HubFact[] = []
  if (profile.direct.value !== null && (profile.direct.count ?? 0) > 0) {
    facts.push({ key: 'direct', ...moneyFact(profile.direct.value), label: t`Achiziții directe`, note: `${directPurchasesCount(profile.direct.count ?? 0)}, ${words}`, link: toBand('ani') })
  }
  if (profile.awards.count !== null && profile.awards.count > 0) {
    const frameworks = profile.frameworks ?? 0
    facts.push({ key: 'awards', value: profile.awards.count, digits: 0, label: t`Contracte atribuite`, note: frameworks > 0 ? t`${words}, plus ${frameworksCount(frameworks)}` : words, link: toBand('contracte') })
  }
  if (profile.direct.suppliers !== null && profile.direct.suppliers > 0) {
    facts.push({ key: 'firms', value: profile.direct.suppliers, digits: 0, label: t`Furnizori, achiziții directe`, note: words, link: toBand('de-la-cine') })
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
      label: t`Achiziții directe pe locuitor`,
      // Months of the year in progress over a whole year's residents: said, so it does not read as a year's.
      note: isPartYear(period) && period.through ? t`până în ${monthText(period.through)}` : words,
      link: toBand('despre'),
    })
  } else if (first !== null && top) {
    facts.push({
      key: 'top',
      ...shareFact(first),
      label: t`Achiziții directe de la primul furnizor`,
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
  // The largest purchases stand only under the figures of the period they were read for, as on the supplier's page.
  const recordsShown = profile !== undefined && !profileQuery.isPlaceholderData && !fellBack && answersChoice(profile.period, choice) ? recordsQuery.data : undefined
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
  const onChoice = (next: PeriodChoice) => choose({ year: next === RECENT ? undefined : next })

  return (
    // The pinned section bar covers no link or button that focus moves back to.
    <div ref={rootRef} className="relative w-full overflow-x-clip bg-background [&_:is(a,button)]:scroll-mt-16">
      <RevealStyles />
      <SmearFilters />
      {profile ? (
        <BuyerBody
          profile={profile}
          choice={choice}
          busy={profileQuery.isPlaceholderData}
          records={{
            data: recordsShown,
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
  readonly records: RecordsRead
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
  const hasDirect = profile.directPublished && (profile.direct.count ?? 0) > 0
  // From whom it buys directly has its band while there is something to say: this period's suppliers, or the years before it.
  const hasSuppliers = profile.directPublished && (profile.direct.count !== 0 || profile.supplierYears.length > 1)
  const pickedYear = periodYear(profile.period)
  const sections: HomeSection[] = [
    ...(anyRecord ? [{ id: 'ani', label: t`An de an`, icon: ChartColumn }] : []),
    ...(empty
      ? []
      : [
          ...(hasSuppliers ? [{ id: 'de-la-cine', label: t`De la cine`, icon: Building2 }] : []),
          ...(hasDirect ? [{ id: 'ce', label: t`Ce cumpără`, icon: Package }] : []),
          { id: 'contracte', label: t`Contracte`, icon: FileText },
          ...(hasDirect ? [{ id: 'cele-mai-mari', label: t`Achiziții directe`, icon: ReceiptText }] : []),
        ]),
    { id: 'despre', label: t`Cum citești`, icon: BookOpen },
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
              {hasSuppliers ? <WhoBand profile={profile} /> : null}
              {hasDirect ? (
                <CategoryBand
                  side="institution"
                  cui={cui}
                  period={profile.period}
                  idPrefix={INSTITUTION_IDS}
                  analysis={{
                    search: institutionLinkOf(cui, { tip: 'directe', period: profile.period, dupa: 'categorie' }),
                    hint: t`achizițiile directe ale instituției pe diviziuni CPV, în analiză`,
                    kind: 'band-what',
                  }}
                />
              ) : null}
              <InstitutionContracts profile={profile} order={search.ordine ?? 'noi'} onOrder={(order) => choose({ ordine: order === 'noi' ? undefined : order })} />
              {hasDirect ? (
                <LargestDirectBand
                  side="institution"
                  period={profile.period}
                  idPrefix={INSTITUTION_IDS}
                  read={{ data: records.data?.direct, isError: records.isError, retry: records.retry }}
                  analysis={{
                    search: institutionLinkOf(cui, { tip: 'directe', period: profile.period, dupa: 'inregistrari' }),
                    hint: t`toate achizițiile directe ale instituției din perioadă, în analiză`,
                    kind: 'largest-direct-all',
                  }}
                />
              ) : null}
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
