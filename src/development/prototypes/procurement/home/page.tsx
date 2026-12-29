import { useState, type ReactNode } from 'react'
import { Link } from '@tanstack/react-router'
import { t } from '@lingui/core/macro'
import { Trans, useLingui } from '@lingui/react/macro'
import { ArrowUpRight, BookOpen, CalendarDays, FileText, Gavel, Landmark, MapPin, ShoppingCart } from 'lucide-react'
import { RuledFrame } from '@/components/landing-skin/ruled-frame'
import { TooltipProvider } from '@/components/ui/tooltip'
import { CornerTicks, CruxMarks, TwoLayerLattice } from '@/features/landing/components/hero-chrome'
import { HomeHowBand, HomeMonthsBand, HomeStandouts, HomeWhatBand } from '@/features/procurement/components/home/home-chart-bands'
import { HomeSourceLine } from '@/features/procurement/components/home/home-chrome'
import { HomeCountiesBand } from '@/features/procurement/components/home/home-context-bands'
import { HomeBand, HomeSectionNav } from '@/features/procurement/components/home/home-section-nav'
import { ProcurementHomeSearchField } from '@/features/procurement/components/home/procurement-home-search-field'
import { OUT_LINK_CLASS } from '@/features/procurement/components/supplier/supplier-parts'
import { useProcurementHomeAwards, useProcurementHomeCategories, useProcurementHomeNational, useProcurementHomeRecentAwards } from '@/features/procurement/hooks/use-procurement-home'
import { useProcurementHomeSellers, useProcurementHomeTrends } from '@/features/procurement/hooks/use-procurement-home-trends'
import { frameworksCount } from '@/features/procurement/lib/buyer-text'
import { contractsCount, countText, directPurchasesBig } from '@/features/procurement/lib/home-format'
import { startSearches, type HomeSection } from '@/features/procurement/lib/home-links'
import { homeYear, type NationalRead } from '@/features/procurement/lib/home-model'
import type { ProcurementHomeMap } from '@/schemas/procurement-home'
import { HUB_SHORTCUT_LINK_CLASS, HubPending, HubSectionHead, HubWayHome } from '@/features/statistics/components/hub/hub-chrome'
import { HubFiguresBand, type HubFact } from '@/features/statistics/components/hub/hub-figures'
import { countedDirect, uncountedDirect } from '../profile/counted'
import { Glossary } from '../profile/glossary'
import { jump } from '../shared/jump'
import { PROTOTYPE_MARKER } from '../shared/sample-picker'
import { LargestBand } from './largest-band'
import { PartiesBand, type Money } from './parties-band'
import { useNationalMarks } from './reads'

/** The four figures a reader comes for, the direct purchases counted as their money is. */
function figuresOf(read: NationalRead): readonly HubFact[] {
  const { year, direct, contract } = read
  const facts: HubFact[] = []
  if (direct.value !== null) facts.push({ key: 'direct', value: Math.round(direct.value / 1e8) / 10, digits: 1, unit: t`mld. lei`, label: t`Achiziții directe, ${year}`, note: direct.count !== null ? t`${directPurchasesBig(direct.count)}, fără TVA` : t`fără TVA`, link: jump('in-timp') })
  if (contract.count !== null) facts.push({ key: 'contracts', value: contract.count, digits: 0, label: t`Contracte atribuite, ${year}`, note: read.frameworks !== null ? t`plus ${frameworksCount(read.frameworks)}` : null, link: jump('mari') })
  if (direct.buyers !== null) facts.push({ key: 'buyers', value: direct.buyers, digits: 0, label: t`Instituții cu achiziții directe`, note: contract.buyers !== null ? t`${countText(contract.buyers)} au atribuit contracte` : null, link: jump('cine') })
  if (direct.suppliers !== null) facts.push({ key: 'suppliers', value: direct.suppliers, digits: 0, label: t`Firme care au vândut direct`, note: contract.suppliers !== null ? t`${countText(contract.suppliers)} au câștigat contracte` : null, link: jump('cine') })
  return facts
}

/** The page's end: its words explained, what is not counted, and the ways on. */
function ReadingBand({ read, year }: { readonly read: NationalRead | undefined; readonly year: number }) {
  const start = startSearches(year)
  const uncounted = read ? uncountedDirect(read.direct) : null
  const ways: readonly { readonly key: string; readonly search: typeof start.awards; readonly label: ReactNode }[] = [
    { key: 'awards', search: start.awards, label: read?.contract.count != null ? t`${contractsCount(read.contract.count)} din ${year}` : t`Contractele din ${year}` },
    { key: 'frameworks', search: start.frameworks, label: read?.frameworks != null ? t`${frameworksCount(read.frameworks)} din ${year}` : t`Acordurile-cadru din ${year}` },
    { key: 'rankings', search: start.rankings, label: t`Clasamente și filtre` },
  ]
  return (
    <HomeBand id="cum-citesti" labelledBy="home-reading-title">
      <HubSectionHead titleId="home-reading-title" title={<Trans>Cum citești cifrele</Trans>} />
      <div className="mt-8">
        <Glossary>
          {uncounted !== null ? (
            <p className="mt-8 max-w-[80ch] text-xs leading-relaxed text-muted-foreground">
              <Trans>Alte {countText(uncounted)} înregistrări din SEAP nu sunt numărate ca achiziții directe: oferte refuzate sau expirate ori valori neconfirmate.</Trans>
            </p>
          ) : null}
          <nav aria-label={t`Mai departe`} className="mt-10 flex flex-wrap gap-x-8 gap-y-2 border-t pt-6">
            {ways.map((way) => (
              <Link key={way.key} to="/procurement/analytics" search={way.search} className={OUT_LINK_CLASS}>
                {way.label}
                <ArrowUpRight className="size-3.5" aria-hidden="true" />
              </Link>
            ))}
          </nav>
        </Glossary>
      </div>
    </HomeBand>
  )
}

/** The front door with each question asked once: seven bands for today's ten. */
export function HomePage() {
  const { i18n } = useLingui()
  const year = homeYear()
  const [money, setMoney] = useState<Money>('contracte')
  const [bought, setBought] = useState<Money>('contracte')
  const [indicator, setIndicator] = useState<ProcurementHomeMap>('lei')
  const national = useProcurementHomeNational(year)
  const categories = useProcurementHomeCategories(year)
  const awards = useProcurementHomeAwards(year)
  const trends = useProcurementHomeTrends(year)
  const sellers = useProcurementHomeSellers(year)
  const marks = useNationalMarks(year)
  const month = national.data?.cutoff.contract ?? null
  const recent = useProcurementHomeRecentAwards(month)
  const read = national.data ? countedDirect(national.data) : undefined
  const state = <T,>(query: { readonly data: T | undefined; readonly isError: boolean; readonly refetch: () => unknown }) => ({ data: query.data, isError: query.isError, retry: () => void query.refetch() })
  const nationalState = { ...state(national), data: read }
  const bands = { ...state(trends), data: trends.data?.bands }
  const sections: readonly HomeSection[] = [
    { id: 'judete', label: t`Pe județe`, icon: MapPin },
    { id: 'ce', label: t`Ce se cumpără`, icon: ShoppingCart },
    { id: 'cine', label: t`Cine cumpără, cine vinde`, icon: Landmark },
    { id: 'mari', label: t`Contracte mari`, icon: FileText },
    { id: 'cum', label: t`Cum`, icon: Gavel },
    { id: 'in-timp', label: t`În timp`, icon: CalendarDays },
    { id: 'cum-citesti', label: t`Cum citești`, icon: BookOpen },
  ]
  return (
    <TooltipProvider delayDuration={0} disableHoverableContent>
      <div className="relative w-full overflow-x-clip bg-background [font-feature-settings:'ss03']" data-dev-marker={PROTOTYPE_MARKER}>
        <section className="relative border-b">
          <TwoLayerLattice idPrefix="procurement-home" />
          <RuledFrame marker="hero" className="py-12 sm:py-16">
            <CornerTicks />
            <div className="grid grid-cols-1 items-start gap-10 lg:grid-cols-12 lg:gap-8">
              <div className="min-w-0 lg:col-span-7">
                <HubWayHome here={t`Achiziții publice`} />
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
                  <ProcurementHomeSearchField />
                </div>
                <nav aria-label={t`Scurtături`} className="mt-4 flex flex-wrap gap-x-5">
                  <Link to="/procurement/analytics" search={{ tip: 'contracte', dupa: 'inregistrari' }} className={HUB_SHORTCUT_LINK_CLASS}>
                    <Trans>Toate contractele</Trans>
                  </Link>
                  <Link to="/procurement/analytics" className={HUB_SHORTCUT_LINK_CLASS}>
                    <Trans>Clasamente</Trans>
                  </Link>
                  <a href="#cum-citesti" className={HUB_SHORTCUT_LINK_CLASS}>
                    <Trans>Cum citești cifrele</Trans>
                  </a>
                </nav>
                <HomeSourceLine month={read ? ([read.cutoff.contract, read.cutoff.direct].filter((entry): entry is string => entry !== null).sort()[0] ?? null) : undefined} className="mt-8" />
              </div>
              <div className="min-w-0 lg:col-span-5">
                <HomeStandouts year={year} categories={state(categories)} largest={state(awards)} national={nationalState} sellers={state(sellers)} bands={bands} />
              </div>
            </div>
            <span className="absolute inset-x-0 top-full z-30 mt-px">
              <CruxMarks />
            </span>
          </RuledFrame>
        </section>
        <HomeSectionNav title={t`Achiziții publice`} sections={sections} />
        <section className="border-b bg-muted/20" aria-label={t`Cifre-cheie`}>
          <RuledFrame>{read ? <HubFiguresBand facts={figuresOf(read)} locale={i18n.locale === 'en' ? 'en' : 'ro'} plain arrow="down" /> : <HubPending rows={3} className="py-8" />}</RuledFrame>
        </section>
        <HomeCountiesBand read={read} year={year} national={nationalState} indicator={indicator} onIndicator={setIndicator} />
        <HomeWhatBand year={year} categories={state(categories)} money={bought} onMoney={setBought} />
        <PartiesBand year={year} national={read} sellers={sellers.data} failed={national.isError || (money === 'contracte' && sellers.isError)} onRetry={() => void (national.isError ? national : sellers).refetch()} money={money} onMoney={setMoney} />
        <LargestBand year={year} month={month} ofYear={awards.data} ofMonth={recent.data} marks={marks.data} />
        <HomeHowBand year={year} trends={state(trends)} bands={bands} />
        <HomeMonthsBand year={year} trends={state(trends)} national={nationalState} />
        <ReadingBand read={national.data} year={year} />
      </div>
    </TooltipProvider>
  )
}
