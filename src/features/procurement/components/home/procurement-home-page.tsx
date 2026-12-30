import { useEffect, useRef } from 'react'
import type { ReactNode } from 'react'
import { Link, useNavigate } from '@tanstack/react-router'
import { t } from '@lingui/core/macro'
import { Trans, useLingui } from '@lingui/react/macro'
import { BookOpen, CalendarDays, FileText, Gavel, Landmark, MapPin, ShoppingCart } from 'lucide-react'
import { RevealStyles, useRevealOnView } from '@/components/landing-skin/reveal'
import { RuledFrame } from '@/components/landing-skin/ruled-frame'
import { SmearFilters, countUpWithin, stopCounting } from '@/features/landing/components/count-up'
import { CornerTicks, CruxMarks, TwoLayerLattice } from '@/features/landing/components/hero-chrome'
import { HUB_SHORTCUT_LINK_CLASS, HubLoadError, HubWayHome } from '@/features/statistics/components/hub/hub-chrome'
import { HubFiguresBand, type HubFact } from '@/features/statistics/components/hub/hub-figures'
import { useWarmRouteCode } from '@/hooks/use-warm-route-code'
import { useLinkLanguage } from '@/lib/hooks/use-link-language'
import { cn } from '@/lib/utils'
import {
  PROCUREMENT_HOME_DEFAULTS,
  parseProcurementHomeSearch,
  type ProcurementHomeSearch,
} from '@/schemas/procurement-home'
import type { HomeCategoriesRead } from '../../api/procurement-home-api'
import {
  useProcurementHomeAwards,
  useProcurementHomeCategories,
  useProcurementHomeMarks,
  useProcurementHomeMonthAwards,
  useProcurementHomeNational,
} from '../../hooks/use-procurement-home'
import type { HomeAwards } from '../../lib/home-awards'
import { countText } from '../../lib/home-format'
import type { NationalRead } from '../../lib/home-model'
import type { SellersRead, TrendsRead, ValueBand } from '../../lib/home-trends'
import { useProcurementHomeSellers, useProcurementHomeTrends } from '../../hooks/use-procurement-home-trends'
import { directPurchasesNote, frameworksNote } from '../../lib/home-text'
import type { HomeSection } from '../../lib/home-links'
import {
  Bone,
  HomeSectionNav,
  HomeSourceLine,
  TextPending,
  type NationalState,
} from './home-chrome'
import { ProcurementHomeSearchField } from './procurement-home-search-field'
import { toBand } from '../profile/to-band'
import { HomeHowBand, HomeMonthsBand, HomeStandouts, HomeWhatBand } from './home-chart-bands'
import { HomeCountiesBand, HomeReadingBand } from './home-context-bands'
import { HomeLargestBand } from './home-largest-band'
import { HomePartiesBand } from './home-parties-band'
import type { ReadState } from './home-parts'

/**
 * `/procurement` — the front door, in the `/ins` and `/companies` hubs'
 * language, with the company profile's pinned bar of bands. Search in the
 * hero with what stands out beside it, the four figures, then one band per
 * question a reader brings: where, what the money buys, who buys and who
 * sells, the largest contracts, how, when, and how to read all of it, with
 * the ways into the analytics page (`/procurement/analytics`).
 *
 * The national picture, the categories and the year's largest contracts are
 * read on the server and seed the page's queries; the charts' reads and the
 * newest month's largest contracts load in the browser. Every band renders,
 * fails and retries on its own read.
 *
 * Contract money is provisional in the served build (framework ceilings
 * counted as awards): it is marked where it leads a band.
 */

export interface ProcurementHomeInitialData {
  /** The disclosure publication a server render was read under (D6); null: unknown, kept nowhere. Absent: not a server render. */
  readonly disclosure?: string | null
  /** The year the page describes, as the loader chose it: the server's reads, or the browser's, go by it. */
  readonly year: number
  readonly national?: NationalRead
  readonly categories?: HomeCategoriesRead
  /** The year's largest contract awards. */
  readonly awards?: HomeAwards
}

function startArrivalEffects(block: Element, delay: number) {
  countUpWithin(block, delay)
}

export function ProcurementHomePage({ search, initial }: { readonly search: ProcurementHomeSearch; readonly initial: ProcurementHomeInitialData }) {
  // Most of this page's links open the explorer: have its code before the tap.
  useWarmRouteCode('/procurement/analytics')
  const { i18n } = useLingui()
  const language = useLinkLanguage()
  const navigate = useNavigate({ from: '/procurement/' })
  const rootRef = useRef<HTMLDivElement>(null)
  const year = initial.year
  const national = useProcurementHomeNational(year, initial.national)
  const categories = useProcurementHomeCategories(year, initial.categories)
  const awards = useProcurementHomeAwards(year, initial.awards)
  // The charts' reads, in the browser only, two requests: nothing of theirs is asked on the server render (PROC-004).
  const trends = useProcurementHomeTrends(year)
  const sellers = useProcurementHomeSellers(year)
  const read = national.data
  // A client-side navigation mounts on skeletons: the blocks arrive, and count up, with the read.
  useRevealOnView(rootRef, startArrivalEffects, read !== undefined)
  // The count-up driver is module state: an unmount mid-flight would leave it ticking.
  useEffect(() => () => stopCounting(), [])

  const choose = <K extends keyof ProcurementHomeSearch>(key: K, value: NonNullable<ProcurementHomeSearch[K]>) =>
    void navigate({
      search: (previous) => ({ ...previous, [key]: value === PROCUREMENT_HOME_DEFAULTS[key] ? undefined : value }),
      replace: true,
      resetScroll: false,
    })
  // Parsed again: the root route passes raw keys through, so an unknown value would otherwise survive.
  const pick = { ...PROCUREMENT_HOME_DEFAULTS, ...parseProcurementHomeSearch(search) }
  // The newest month with enough data; its contracts are read only while the page shows them, as the year's drawing is.
  const month = read?.cutoff.contract
  const ofMonth = pick.mari === 'luna' && month !== null
  const monthAwards = useProcurementHomeMonthAwards(ofMonth ? (month ?? null) : null)
  const marks = useProcurementHomeMarks(year, !ofMonth)

  // The figures under the header, then the map, then a band per question (owner, 1 December 2026).
  const sections: readonly HomeSection[] = [
    { id: 'judete', label: t`Pe județe`, icon: MapPin },
    { id: 'ce', label: t`Ce se cumpără`, icon: ShoppingCart },
    { id: 'cine', label: t`Cine cumpără, cine vinde`, icon: Landmark },
    { id: 'mari', label: t`Contracte mari`, icon: FileText },
    { id: 'cum', label: t`Cum`, icon: Gavel },
    { id: 'in-timp', label: t`În timp`, icon: CalendarDays },
    { id: 'despre', label: t`Cum citești`, icon: BookOpen },
  ]
  const retry = (query: { readonly refetch: () => unknown }) => () => void query.refetch()
  const nationalState: NationalState = { isError: national.isError, retry: retry(national) }
  const nationalRead: ReadState<NationalRead> = { data: read, isError: national.isError, retry: retry(national) }
  const categoriesState: ReadState<HomeCategoriesRead> = { data: categories.data, isError: categories.isError, retry: retry(categories) }
  const awardsState: ReadState<HomeAwards> = { data: awards.data, isError: awards.isError, retry: retry(awards) }
  const trendsState: ReadState<TrendsRead> = { data: trends.data, isError: trends.isError, retry: retry(trends) }
  const sellersState: ReadState<SellersRead> = { data: sellers.data, isError: sellers.isError, retry: retry(sellers) }
  // The value bands ride in the trends request.
  const bandsState: ReadState<readonly ValueBand[]> = { data: trends.data?.bands, isError: trends.isError, retry: retry(trends) }
  // The month's contracts wait for the national read, which says the month: its failure is theirs, with its retry.
  const largest = !ofMonth ? awards : month === undefined ? national : monthAwards
  // The source is complete to the earlier of the two feeds' newest full months.
  const sourceMonth = read
    ? ([read.cutoff.contract, read.cutoff.direct].filter((month): month is string => Boolean(month)).sort()[0] ?? null)
    : national.isError
      ? null
      : undefined

  return (
    // `ss03` is Inter's round commas and quotes, as on the landing and the national budget page. The scroll margin keeps
    // a control the keyboard goes back to out from under the pinned bar.
    <div ref={rootRef} className="relative w-full overflow-x-clip bg-background [font-feature-settings:'ss03'] [&_:is(a,button)]:scroll-mt-16">
      <RevealStyles />
      <SmearFilters />

      <section className="relative border-b">
        <TwoLayerLattice idPrefix="procurement-home" />
        <RuledFrame marker="hero" className="py-12 sm:py-16 lg:py-20">
          <CornerTicks />
          {/* The source closes the hero: under the buyers on a phone; from a wide screen, at the hero's foot, just above its bottom rule, however tall the buyers panel is. */}
          <div className="grid grid-cols-1 items-start gap-10 lg:grid-cols-12 lg:gap-8">
            <div className="min-w-0 lg:col-span-7">
              <HubWayHome here={t`Achiziții publice`} />
              {/* Two lines at every width, each fitting its line on a phone: below `sm` the size follows the longer line,
                  the English „What the state buys" (about 9em at the polish's spacing; the Romanian is 8.2em). */}
              <h1 className="mt-5 text-[clamp(1.75rem,10.9vw_-_0.3rem,2.75rem)] font-extrabold leading-[0.96] tracking-[-0.04em] text-foreground [word-spacing:0.06em] sm:text-6xl lg:text-7xl">
                <Trans>
                  Ce cumpără statul
                  <br />
                  și de la cine
                </Trans>
              </h1>
              <p className="mt-5 max-w-[46ch] text-balance text-lg leading-relaxed tracking-normal text-muted-foreground sm:text-xl">
                <Trans>Fiecare contract și fiecare achiziție directă a instituțiilor publice, cu firma care a câștigat și suma atribuită.</Trans>
              </p>
              <div className="mt-6 sm:mt-7">
                <ProcurementHomeSearchField autoFocus />
              </div>
              <nav aria-label={t`Scurtături`} className="mt-4">
                <span className="block text-sm text-muted-foreground sm:inline sm:align-middle">
                  <Trans>Sau mergi direct la</Trans>
                </span>
                <span className="flex flex-wrap gap-x-4 sm:ml-4 sm:inline-flex sm:gap-y-1.5 sm:align-middle">
                  <Link to="/procurement/analytics" search={{ tip: 'contracte', dupa: 'inregistrari', ...language }} className={HUB_SHORTCUT_LINK_CLASS}>
                    <Trans>Toate contractele</Trans>
                  </Link>
                  <Link to="/procurement/analytics" search={language} className={HUB_SHORTCUT_LINK_CLASS}>
                    <Trans>Clasamente</Trans>
                  </Link>
                  <a href="#despre" className={HUB_SHORTCUT_LINK_CLASS}>
                    <Trans>Cum citești cifrele</Trans>
                  </a>
                </span>
              </nav>
            </div>
            <div className="min-w-0 lg:col-span-5">
              <HomeStandouts year={year} categories={categoriesState} largest={awardsState} national={nationalRead} sellers={sellersState} bands={bandsState} />
            </div>
            <HomeSourceLine month={sourceMonth} className="min-w-0 lg:absolute lg:inset-x-8 lg:bottom-6" />
          </div>
          {/* The crux on the hero's bottom rule, where the pinned bar begins; above the bar, which would cover its lower half. */}
          <span className="absolute inset-x-0 top-full z-30 mt-px">
            <CruxMarks />
          </span>
        </RuledFrame>
      </section>

      <HomeSectionNav title={t`Achiziții publice`} sections={sections} />

      <section className="border-b bg-muted/20" aria-label={t`Cifre-cheie`}>
        <RuledFrame>
          {read ? (
            <HubFiguresBand facts={homeFacts(read)} locale={i18n.locale === 'en' ? 'en' : 'ro'} plain arrow="down" />
          ) : national.isError ? (
            <div className="py-8">
              <HubLoadError onRetry={nationalState.retry} />
            </div>
          ) : (
            <HomeFiguresPending year={year} />
          )}
        </RuledFrame>
      </section>
      <HomeCountiesBand
        read={read}
        year={year}
        national={nationalState}
        indicator={pick.indicator}
        onIndicator={(value) => choose('indicator', value)}
      />
      {/* Each band stands on its own read: the categories and the largest awards (the server's), the charts' (the browser's). */}
      <HomeWhatBand year={year} categories={categoriesState} money={pick.bani} onMoney={(value) => choose('bani', value)} />
      <HomePartiesBand year={year} national={nationalRead} sellers={sellersState} money={pick.cine} onMoney={(value) => choose('cine', value)} />
      <HomeLargestBand
        year={year}
        month={month}
        view={ofMonth ? 'luna' : 'an'}
        onView={(value) => choose('mari', value)}
        awards={{ data: ofMonth ? monthAwards.data : awards.data, isError: largest.isError, retry: retry(largest) }}
        marks={{ data: marks.data, isError: marks.isError, retry: retry(marks) }}
      />
      <HomeHowBand year={year} trends={trendsState} bands={bandsState} />
      <HomeMonthsBand year={year} trends={trendsState} national={nationalRead} />
      <HomeReadingBand read={read} year={year} />
    </div>
  )
}

// ────────────────────────────────────────────────────────── the figures ──

/**
 * The figures band before the national read: the four cells in the band's
 * own geometry (`HubFiguresBand`), each with its term — known before the
 * numbers are — and the number's and the note's places held.
 */
function HomeFiguresPending({ year }: { readonly year: number }) {
  const terms: readonly { readonly key: string; readonly term: ReactNode }[] = [
    { key: 'direct', term: <Trans>Achiziții directe, {year}</Trans> },
    { key: 'contracts', term: <Trans>Contracte atribuite, {year}</Trans> },
    { key: 'buyers', term: <Trans>Instituții cu achiziții directe</Trans> },
    { key: 'suppliers', term: <Trans>Furnizori la achiziții directe</Trans> },
  ]
  return (
    <div aria-busy="true">
      <p className="sr-only" role="status">
        <Trans>Se încarcă cifrele achizițiilor…</Trans>
      </p>
      <div className="grid grid-cols-2 lg:grid-cols-4">
        {terms.map(({ key, term }, index) => (
          <div
            key={key}
            className={cn(
              'flex flex-col px-5 py-6 sm:py-7',
              index % 2 === 1 && 'border-l',
              index >= 2 && 'border-t lg:border-t-0',
              index >= 1 && 'lg:border-l',
            )}
          >
            <span className="order-2 mt-2.5 flex flex-1 flex-col">
              <span className="block text-sm font-medium leading-snug text-foreground">{term}</span>
              <span className="mt-auto block pt-3 text-xs leading-relaxed">
                <TextPending lines={1} narrow={2} />
              </span>
            </span>
            <span className="order-1 block text-2xl sm:text-4xl" aria-hidden="true">
              <Bone className="w-24 sm:w-32" />
            </span>
          </div>
        ))}
      </div>
    </div>
  )
}

/** The four figures a reader comes for; each opens the band that breaks it down. */
function homeFacts(read: NationalRead): readonly HubFact[] {
  const { year, direct, contract } = read
  const facts: HubFact[] = []
  if (direct.value !== null) {
    facts.push({
      key: 'direct',
      value: Math.round(direct.value / 100_000_000) / 10,
      digits: 1,
      unit: t`mld. lei`,
      label: <Trans>Achiziții directe, {year}</Trans>,
      note: direct.count !== null ? directPurchasesNote(direct.count) : <Trans>Fără TVA</Trans>,
      link: toBand('in-timp'),
    })
  }
  if (contract.count !== null) {
    facts.push({
      key: 'contracts',
      value: contract.count,
      digits: 0,
      label: <Trans>Contracte atribuite, {year}</Trans>,
      note: read.frameworks !== null ? frameworksNote(read.frameworks) : '',
      link: toBand('mari'),
    })
  }
  if (direct.buyers !== null) {
    facts.push({
      key: 'buyers',
      value: direct.buyers,
      digits: 0,
      label: <Trans>Instituții cu achiziții directe</Trans>,
      note: contract.buyers !== null ? <Trans>{countText(contract.buyers)} au atribuit contracte</Trans> : '',
      link: toBand('cine-cumpara'),
    })
  }
  if (direct.suppliers !== null) {
    facts.push({
      key: 'suppliers',
      value: direct.suppliers,
      digits: 0,
      label: <Trans>Furnizori la achiziții directe</Trans>,
      note: contract.suppliers !== null ? <Trans>{countText(contract.suppliers)} au câștigat contracte</Trans> : '',
      link: toBand('cine-vinde'),
    })
  }
  return facts
}
