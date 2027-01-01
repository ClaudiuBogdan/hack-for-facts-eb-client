import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { Link } from '@tanstack/react-router'
import { plural, t } from '@lingui/core/macro'
import { Trans, useLingui } from '@lingui/react/macro'
import { ArrowDown, Building2, CalendarDays, FileText, Gavel, MapPin, ShoppingCart, Store } from 'lucide-react'
import { IndicatorToggle } from '@/components/landing-skin/indicator-toggle'
import { RevealStyles, useRevealOnView } from '@/components/landing-skin/reveal'
import { RuledFrame } from '@/components/landing-skin/ruled-frame'
import { SmearFilters, countUpWithin, stopCounting } from '@/features/landing/components/count-up'
import { CornerTicks, CruxMarks, TwoLayerLattice } from '@/features/landing/components/hero-chrome'
import { Bone, HomeBand, HomeSectionNav, HomeSourceLine, ProvisionalMark, SHOW_MORE_CLASS } from '@/features/procurement/components/home/home-chrome'
import { HomeCountiesBand } from '@/features/procurement/components/home/home-context-bands'
import { HomeStartBand } from './home-start-band'
import { CategoryRows, PartyRows, PendingRows } from '@/features/procurement/components/home/home-rows'
import { ProcurementHomeSearchField } from '@/features/procurement/components/home/procurement-home-search-field'
import { useCutoff } from '@/features/procurement/hooks/use-procurement-analytics'
import { useProcurementHomeCategories, useProcurementHomeNational } from '@/features/procurement/hooks/use-procurement-home'
import { POPULATIONS, comparableFromOf, takesFilter, type AnalyticsUrlSearch } from '@/features/procurement/lib/analytics-model'
import { countText, dayText, lowerFirst, moneyText, percentText, unitCount } from '@/features/procurement/lib/home-format'
import type { HomeSection } from '@/features/procurement/lib/home-links'
import { homeYear, tidyName, tidyTitle, type NationalRead, type Ranking } from '@/features/procurement/lib/home-model'
import { directPurchasesNote, frameworksNote } from '@/features/procurement/lib/home-text'
import { daSuppliersUnavailableText } from '@/features/procurement/lib/withheld-party'
import { HUB_CAPTION_CLASS, HUB_SHORTCUT_LINK_CLASS, HubLoadError, HubSectionHead, HubWayHome } from '@/features/statistics/components/hub/hub-chrome'
import { HubFiguresBand, type HubFact } from '@/features/statistics/components/hub/hub-figures'
import { HubInfoNote } from '@/features/statistics/components/hub/hub-info-note'
import { cn } from '@/lib/utils'
import type { ProcurementHomeMap } from '@/schemas/procurement-home'
import { ContractSpikes, LegendMark, MonthHeat, PairedShare, ProcedureYears, REST_FILL, ShareBar, Treemap, UNATTRIBUTED_FILL, shortMonths, type ProcedureGroup, type ShareSegment } from './home-redesign.charts'
import { analyticsLink, monthGrid, useDirectConcentration, useLargest, useSellers, useTrends, useValueBands, type LargestRow, type ValueBand } from './home-redesign.data'

/**
 * `/procurement`, redesigned (prototype): the hubs' frame — lattice head,
 * search, pinned bar, figures, one band per question — with a chart in each
 * band where the page had a list. Live reads only. Contract money is the
 * awarded value as published, marked provisional wherever it leads; direct
 * purchases are without VAT; the two populations are never added.
 */

const PROTOTYPE_MARKER = 'TRANSPARENTA_PROTOTYPE_MUST_NOT_SHIP'

type Grain = 'contracte' | 'directe'

export interface HomeRedesignOptions {
  /** The hero's panel: what stands out in the year, or the largest buyers (today's). */
  readonly hero: 'evidenta' | 'clasament'
  /** The categories: by area, or as today's rows. */
  readonly categories: 'treemap' | 'bare'
}

interface ReadState<T> {
  readonly data: T | undefined
  readonly isError: boolean
  readonly retry: () => void
}

const stateOf = <T,>(query: { readonly data: T | undefined; readonly isError: boolean; readonly refetch: () => unknown }): ReadState<T> => ({ data: query.data, isError: query.isError, retry: () => void query.refetch() })

/** A read's place: the answer, its failure with a retry, or its shape while it loads. */
function Slot<T>({ state, pending, children }: { readonly state: ReadState<T>; readonly pending: ReactNode; readonly children: (data: T) => ReactNode }) {
  if (state.data !== undefined) return <>{children(state.data)}</>
  if (state.isError) return <HubLoadError onRetry={state.retry} />
  return <>{pending}</>
}

function ChartPending({ className }: { readonly className?: string }) {
  return <div className={cn('animate-pulse bg-muted', className)} aria-hidden="true" />
}

function AnalyticsLink({ search, children }: { readonly search: AnalyticsUrlSearch; readonly children: ReactNode }) {
  return (
    <Link to="/procurement/analytics" search={search} className={cn(SHOW_MORE_CLASS, 'mt-2')}>
      {children}
    </Link>
  )
}

const grainToggle = (label: string, value: Grain, onChange: (value: Grain) => void, names: Readonly<Record<Grain, string>>) => (
  <div className="sm:w-fit">
    <IndicatorToggle
      label={label}
      options={[
        { key: 'contracte', label: names.contracte },
        { key: 'directe', label: names.directe },
      ]}
      value={value}
      onChange={onChange}
    />
  </div>
)

export function HomeRedesignPage({ hero, categories: categoriesView }: HomeRedesignOptions) {
  const { i18n } = useLingui()
  const rootRef = useRef<HTMLDivElement>(null)
  const year = homeYear()
  const national = useProcurementHomeNational(year)
  const categories = useProcurementHomeCategories(year)
  const trends = useTrends(year)
  const sellers = useSellers(year)
  const largest = useLargest(year)
  // After the national picture: the page's reads do not all leave at once.
  const bands = useValueBands(year, national.data !== undefined || national.isError)
  const cutoff = useCutoff()
  const read = national.data
  useRevealOnView(rootRef, countUpWithin, read !== undefined)
  useEffect(() => () => stopCounting(), [])

  const [indicator, setIndicator] = useState<ProcurementHomeMap>('lei')
  const nationalState = stateOf(national)
  const sourceMonth = read ? ([read.cutoff.contract, read.cutoff.direct].filter((month): month is string => Boolean(month)).sort()[0] ?? null) : national.isError ? null : undefined

  const sections: readonly HomeSection[] = [
    { id: 'judete', label: t`Pe județe`, icon: MapPin },
    { id: 'ce', label: t`Ce se cumpără`, icon: ShoppingCart },
    { id: 'mari', label: t`Contracte mari`, icon: FileText },
    { id: 'cine-cumpara', label: t`Cine cumpără`, icon: Building2 },
    { id: 'cine-vinde', label: t`Cine vinde`, icon: Store },
    { id: 'cum', label: t`Cum`, icon: Gavel },
    { id: 'in-timp', label: t`În timp`, icon: CalendarDays },
  ]

  return (
    <div ref={rootRef} className="relative w-full overflow-x-clip bg-background [font-feature-settings:'ss03']" data-dev-marker={PROTOTYPE_MARKER}>
      <RevealStyles />
      <SmearFilters />

      <section className="relative border-b">
        <TwoLayerLattice idPrefix="procurement-home-redesign" />
        <RuledFrame marker="hero" className="py-12 sm:py-16 lg:py-20">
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
              <nav aria-label={t`Scurtături`} className="mt-4">
                <span className="block text-sm text-muted-foreground sm:inline sm:align-middle">
                  <Trans>Sau mergi direct la</Trans>
                </span>
                <span className="flex flex-wrap gap-x-4 sm:ml-4 sm:inline-flex sm:gap-y-1.5 sm:align-middle">
                  <Link to="/procurement/analytics" search={analyticsLink('contracte', year, { axis: 'inregistrari' })} className={HUB_SHORTCUT_LINK_CLASS}>
                    <Trans>Toate contractele</Trans>
                  </Link>
                  <Link to="/procurement/analytics" className={HUB_SHORTCUT_LINK_CLASS}>
                    <Trans>Analize</Trans>
                  </Link>
                </span>
              </nav>
            </div>
            <div className="min-w-0 lg:col-span-5">
              {hero === 'evidenta' ? (
                <HeroStandouts
                  year={year}
                  categoryLabel={(() => {
                    const top = categories.data?.contract[0]
                    return top && top.share !== null ? { share: top.share, label: lowerFirst(i18n._(top.category.label)) } : undefined
                  })()}
                  categoriesFailed={categories.isError}
                  largest={stateOf(largest)}
                  sellers={stateOf(sellers)}
                  trends={stateOf(trends)}
                  bands={stateOf(bands)}
                />
              ) : (
                <HeroBuyers read={read} year={year} national={nationalState} />
              )}
            </div>
            <HomeSourceLine month={sourceMonth} className="min-w-0 lg:absolute lg:inset-x-8 lg:bottom-6" />
          </div>
          <span className="absolute inset-x-0 top-full z-30 mt-px">
            <CruxMarks />
          </span>
        </RuledFrame>
      </section>

      <HomeSectionNav title={t`Achiziții publice`} sections={sections} />

      <section className="border-b bg-muted/20" aria-label={t`Cifre-cheie`}>
        <RuledFrame>
          <Slot state={nationalState} pending={<div className="h-36 sm:h-40" aria-busy="true" />}>
            {(data) => <HubFiguresBand facts={homeFacts(data)} locale={i18n.locale === 'en' ? 'en' : 'ro'} plain arrow="down" />}
          </Slot>
        </RuledFrame>
      </section>

      {/* The figures under the header, then the map, then the other bands (owner, 1 December 2026). */}
      <HomeCountiesBand read={read} year={year} national={nationalState} indicator={indicator} onIndicator={setIndicator} />
      <WhatBand year={year} categories={stateOf(categories)} view={categoriesView} />
      <LargestBand year={year} largest={stateOf(largest)} />
      <BuyersBand year={year} read={read} national={nationalState} trends={stateOf(trends)} />
      <SellersBand year={year} national={nationalState} sellers={stateOf(sellers)} />
      <HowBand year={year} trends={stateOf(trends)} bands={stateOf(bands)} floor={cutoff.data?.contractFloor} />
      <MonthsBand year={year} trends={stateOf(trends)} cutoff={read?.cutoff.direct ?? null} cutoffKnown={read !== undefined} />
      <HomeStartBand year={year} />
    </div>
  )
}

// ──────────────────────────────────────────────────────────── the hero ──

function StandoutRow({ figure, label, hash, pending, failed }: { readonly figure: string | undefined; readonly label: ReactNode; readonly hash: string; readonly pending: boolean; readonly failed: boolean }) {
  if (failed && figure === undefined) return null
  return (
    <li>
      <a href={`#${hash}`} className="group grid grid-cols-[6.5rem_minmax(0,1fr)_auto] items-baseline gap-x-3 px-1 py-2.5 transition-colors hover:bg-muted/40 sm:grid-cols-[8.25rem_minmax(0,1fr)_auto]">
        <span className="text-xl font-semibold tabular-nums tracking-tight text-foreground sm:text-2xl">{figure ?? (pending ? <Bone className="w-16" /> : '—')}</span>
        <span className="text-sm leading-snug text-muted-foreground group-hover:text-foreground">{label}</span>
        <ArrowDown className="size-3.5 self-center text-muted-foreground" aria-hidden="true" />
      </a>
    </li>
  )
}

/** What stands out in the year, a figure per band, each read by its own band's request. */
function HeroStandouts({
  year,
  categoryLabel,
  categoriesFailed,
  largest,
  sellers,
  trends,
  bands,
}: {
  readonly year: number
  readonly categoryLabel: { readonly share: number; readonly label: string } | undefined
  readonly categoriesFailed: boolean
  readonly largest: ReadState<{ readonly rows: readonly LargestRow[] }>
  readonly sellers: ReadState<{ readonly shares: { readonly joint: number } }>
  readonly trends: ReadState<{ readonly buyers: Ranking }>
  readonly bands: ReadState<readonly ValueBand[]>
}) {
  const top = largest.data?.rows.find((row) => row.value !== null)
  const buyersShare = trends.data ? trends.data.buyers.rows.reduce((sum, row) => sum + (row.share ?? 0), 0) : undefined
  const small = bands.data?.[0]
  return (
    <section className="border bg-background p-5 shadow-sm sm:p-6" aria-labelledby="procurement-redesign-standouts-title">
      <h2 id="procurement-redesign-standouts-title" className="text-sm font-semibold text-foreground">
        <Trans>Ce iese în evidență în {year}</Trans>
      </h2>
      <ul className="mt-3 divide-y divide-border/70 border-y border-border/70">
        <StandoutRow
          hash="ce"
          figure={categoryLabel ? percentText(categoryLabel.share, 0) : undefined}
          label={categoryLabel ? <Trans>din valoarea contractelor merge pe {categoryLabel.label}</Trans> : <Trans>din valoarea contractelor, cea mai mare categorie</Trans>}
          pending={!categoriesFailed}
          failed={categoriesFailed}
        />
        <StandoutRow
          hash="mari"
          figure={top?.value != null ? moneyText(top.value) : undefined}
          label={<Trans>cel mai mare contract atribuit în {year}</Trans>}
          pending={!largest.isError}
          failed={largest.isError}
        />
        <StandoutRow
          hash="cine-cumpara"
          figure={buyersShare !== undefined ? percentText(buyersShare, 0) : undefined}
          label={<Trans>din valoarea contractelor vine de la primii 10 cumpărători</Trans>}
          pending={!trends.isError}
          failed={trends.isError}
        />
        <StandoutRow
          hash="cine-vinde"
          figure={sellers.data ? percentText(sellers.data.shares.joint, 0) : undefined}
          label={<Trans>din valoarea contractelor a fost câștigată de firme în asociere</Trans>}
          pending={!sellers.isError}
          failed={sellers.isError}
        />
        <StandoutRow
          hash="cum"
          figure={small ? percentText(small.countShare, 0) : undefined}
          label={<Trans>din achizițiile directe sunt sub 1.000 de lei</Trans>}
          pending={!bands.isError}
          failed={bands.isError}
        />
      </ul>
      <p className="mt-3 text-xs text-muted-foreground">
        <Trans>Valorile contractelor sunt cele atribuite, nu plăți.</Trans> <ProvisionalMark plain />
      </p>
    </section>
  )
}

const HERO_BUYERS = 5

/** Today's hero panel: the largest buyers, by direct purchases or by contracts. */
function HeroBuyers({ read, year, national }: { readonly read: NationalRead | undefined; readonly year: number; readonly national: ReadState<NationalRead> }) {
  const [buyers, setBuyers] = useState<Grain>('directe')
  const grain = buyers === 'contracte' ? 'contract' : 'direct'
  return (
    <section className="border bg-background p-5 shadow-sm sm:p-6" aria-labelledby="procurement-redesign-buyers-hero-title">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
        <h2 id="procurement-redesign-buyers-hero-title" className="text-sm font-semibold text-foreground">
          <Trans>Cine cumpără cel mai mult, {year}</Trans>
        </h2>
        <IndicatorToggle
          label={t`Clasamentul după`}
          options={[
            { key: 'directe', label: t`Directe` },
            { key: 'contracte', label: t`Contracte` },
          ]}
          value={buyers}
          onChange={setBuyers}
        />
      </div>
      <div className="mt-4">
        <Slot state={national} pending={<PendingRows plain shape="party" rows={HERO_BUYERS} dense />}>
          {(data) => <PartyRows plain key={grain} ranking={data.buyers[grain]} grain={grain} kind="authority" year={year} limit={HERO_BUYERS} dense />}
        </Slot>
      </div>
      <p className="mt-3 text-xs text-muted-foreground">
        {grain === 'contract' ? <Trans>După numărul de contracte atribuite.</Trans> : read?.buyers.direct.rankedBy === 'count' ? <Trans>După numărul de achiziții directe.</Trans> : <Trans>După valoarea achizițiilor directe, fără TVA.</Trans>}
      </p>
    </section>
  )
}

// ────────────────────────────────────────────────────────── the figures ──

function toBand(hash: string): HubFact['link'] {
  return function BandLink(label: ReactNode, className: string) {
    return (
      <a href={`#${hash}`} className={className}>
        {label}
      </a>
    )
  }
}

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
    facts.push({ key: 'contracts', value: contract.count, digits: 0, label: <Trans>Contracte atribuite, {year}</Trans>, note: read.frameworks !== null ? frameworksNote(read.frameworks) : '', link: toBand('mari') })
  }
  if (direct.buyers !== null) {
    facts.push({
      key: 'buyers',
      value: direct.buyers,
      digits: 0,
      label: <Trans>Instituții cu achiziții directe</Trans>,
      note: contract.buyers !== null ? <Trans>{countText(contract.buyers)} au atribuit contracte</Trans> : '',
      link: toBand('judete'),
    })
  }
  if (direct.suppliers !== null) {
    facts.push({
      key: 'suppliers',
      value: direct.suppliers,
      digits: 0,
      label: <Trans>Firme care au vândut direct statului</Trans>,
      note: contract.suppliers !== null ? <Trans>{countText(contract.suppliers)} au câștigat contracte</Trans> : '',
      link: toBand('cine-vinde'),
    })
  }
  return facts
}

// ───────────────────────────────────────────────────── what the money buys ──

const CATEGORY_ROWS = 8

function WhatBand({ year, categories, view }: { readonly year: number; readonly categories: ReadState<{ readonly contract: readonly CategoryRow[]; readonly direct: readonly CategoryRow[] }>; readonly view: HomeRedesignOptions['categories'] }) {
  const { i18n } = useLingui()
  const [money, setMoney] = useState<Grain>('contracte')
  const [open, setOpen] = useState(false)
  const grain = money === 'contracte' ? 'contract' : 'direct'
  const rows = categories.data?.[grain] ?? []
  const first = rows.find((row) => row.value !== null && row.share !== null)
  return (
    <HomeBand id="ce" labelledBy="procurement-redesign-what-title">
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        <div className="lg:sticky lg:top-20 lg:col-span-4 lg:self-start">
          <HubSectionHead
            titleId="procurement-redesign-what-title"
            title={
              <Trans>
                Pe ce se duc
                <br />
                banii publici
              </Trans>
            }
            lede={
              first?.share != null && first.value !== null ? (
                money === 'contracte' ? (
                  <>
                    <Trans>
                      {percentText(first.share, 0)} din valoarea contractelor din {year}: {lowerFirst(i18n._(first.category.label))}, {moneyText(first.value)}.
                    </Trans>{' '}
                    <ProvisionalMark plain />
                  </>
                ) : (
                  <Trans>
                    {percentText(first.share, 0)} din valoarea achizițiilor directe din {year}: {lowerFirst(i18n._(first.category.label))}, {moneyText(first.value)}.
                  </Trans>
                )
              ) : undefined
            }
          />
        </div>
        <div className="lg:col-span-7 lg:col-start-6" data-reveal>
          <div className="flex flex-wrap items-center justify-between gap-3">
            {grainToggle(t`Banii din`, money, setMoney, { contracte: t`Contracte`, directe: t`Achiziții directe` })}
            <HubInfoNote>
              <p>
                <Trans>Categoriile grupează codurile CPV ale achizițiilor. Valorile contractelor sunt cele atribuite; ale achizițiilor directe sunt fără TVA. Cele două nu se adună.</Trans>
              </p>
            </HubInfoNote>
          </div>
          <div className="mt-3">
            <Slot state={categories} pending={view === 'treemap' ? <ChartPending className="mt-10 h-80" /> : <PendingRows plain shape="category" rows={CATEGORY_ROWS} />}>
              {() =>
                view === 'treemap' ? (
                  <Treemap
                    key={grain}
                    title={money === 'contracte' ? t`Valoarea contractelor din ${year}, pe categorii` : t`Valoarea achizițiilor directe din ${year}, pe categorii`}
                    items={rows.flatMap((row) =>
                      row.value !== null && row.value > 0
                        ? [{ key: row.category.key, label: i18n._(row.category.label), value: row.value, share: row.share, detail: `${moneyText(row.value)}${row.share !== null ? ` · ${percentText(row.share)}` : ''} · ${unitCount(grain, row.count)}` }]
                        : [],
                    )}
                  />
                ) : (
                  <>
                    <CategoryRows plain key={grain} className="mt-2" rows={open ? rows : rows.slice(0, CATEGORY_ROWS)} grain={grain} />
                    {rows.length > CATEGORY_ROWS ? (
                      <button type="button" onClick={() => setOpen((value) => !value)} className={SHOW_MORE_CLASS} aria-expanded={open}>
                        {open ? <Trans>Arată mai puține</Trans> : plural(rows.length, { few: 'Toate cele # categorii', other: 'Toate cele # de categorii' })}
                      </button>
                    ) : null}
                  </>
                )
              }
            </Slot>
          </div>
          <AnalyticsLink search={analyticsLink(money, year, { axis: 'cpv', level: 'diviziune' }, { masura: 'lei' })}>
            <Trans>Toate categoriile, pe coduri CPV</Trans>
          </AnalyticsLink>
        </div>
      </div>
    </HomeBand>
  )
}

type CategoryRow = Parameters<typeof CategoryRows>[0]['rows'][number]

// ───────────────────────────────────────────── the year's largest contracts ──

const LARGEST_ROWS = 6

function LargestBand({ year, largest }: { readonly year: number; readonly largest: ReadState<{ readonly rows: readonly LargestRow[]; readonly abstained: boolean }> }) {
  const [active, setActive] = useState<string | null>(null)
  const [open, setOpen] = useState(false)
  const rows = (largest.data?.rows ?? []).filter((row) => row.value !== null)
  const shown = open ? rows : rows.slice(0, LARGEST_ROWS)
  const months = shortMonths()
  // How many of the listed contracts were signed in each month: the lede names the fullest.
  const perMonth = Array.from({ length: 12 }, (_, month) => rows.filter((row) => Number(row.date?.slice(5, 7)) === month + 1).length)
  const fullest = perMonth.indexOf(Math.max(...perMonth))
  return (
    <HomeBand id="mari" labelledBy="procurement-redesign-largest-title">
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        <div className="lg:sticky lg:top-20 lg:col-span-4 lg:self-start">
          <HubSectionHead
            titleId="procurement-redesign-largest-title"
            title={
              <Trans>
                Cele mai mari
                <br />
                contracte din {year}
              </Trans>
            }
            lede={
              rows[0]?.value != null && rows.length > 1 ? (
                <>
                  <Trans>
                    Primele {rows.length} contracte, de la {moneyText(rows[rows.length - 1]?.value ?? 0)} la {moneyText(rows[0].value)}.
                  </Trans>{' '}
                  <ProvisionalMark plain />
                </>
              ) : undefined
            }
          />
        </div>
        <div className="lg:col-span-7 lg:col-start-6" data-reveal>
          <Slot state={largest} pending={<ChartPending className="h-52" />}>
            {() =>
              rows.length === 0 ? (
                <p className="border-y py-4 text-sm text-muted-foreground">
                  <Trans>Lista contractelor din {year} nu poate fi citită acum.</Trans>
                </p>
              ) : (
                <>
                  <div className="flex items-start justify-between gap-3">
                    <p className={HUB_CAPTION_CLASS}>
                      <Trans>Când au fost semnate și cât valorează</Trans>
                    </p>
                    <HubInfoNote>
                      <p>
                        <Trans>Valoarea atribuită, așa cum a fost publicată în SEAP: nu e o plată. Lista poate cuprinde și acorduri-cadru sau concesiuni, a căror valoare e un plafon.</Trans>
                      </p>
                      <p>
                        <Trans>Câștigătorul apare doar când contractul are o singură firmă numită; contractele câștigate în asociere își arată firmele pe pagina lor.</Trans>
                      </p>
                    </HubInfoNote>
                  </div>
                  <p className="mt-1 min-h-5 text-sm text-muted-foreground">
                    {fullest >= 0 && (perMonth[fullest] ?? 0) > 1 ? (
                      <Trans>
                        Cele mai multe, {perMonth[fullest]}, în {months[fullest]}.
                      </Trans>
                    ) : null}
                  </p>
                  <div className="mt-8">
                    <ContractSpikes rows={rows} year={year} active={active} onActive={setActive} label={(row) => tidyTitle(row.title) ?? t`Fără titlu publicat`} />
                  </div>
                  <ol className="mt-6 divide-y divide-border/70 border-y border-border/70">
                    {shown.map((row, index) => {
                      const body = (
                        <>
                          <span className="pt-0.5 text-xs tabular-nums text-muted-foreground">{index + 1}</span>
                          <span className="min-w-0">
                            <span className="line-clamp-2 text-sm font-medium leading-snug text-foreground group-hover:underline group-hover:underline-offset-4">{tidyTitle(row.title) ?? (row.detailsPending ? t`Titlu încă nepublicat` : t`Fără titlu publicat`)}</span>
                            <span className="mt-1 block truncate text-xs text-muted-foreground">
                              {row.authority.name ? tidyName(row.authority.name) : '—'}
                              {row.supplier.name ? ` → ${tidyName(row.supplier.name)}` : ''}
                            </span>
                          </span>
                          <span className="text-right">
                            <span className="block whitespace-nowrap text-sm font-semibold tabular-nums text-foreground">{row.value === null ? '—' : moneyText(row.value)}</span>
                            <span className="block whitespace-nowrap text-xs text-muted-foreground">{row.date ? dayText(row.date) : ''}</span>
                          </span>
                        </>
                      )
                      const className = cn('group grid grid-cols-[1.5rem_minmax(0,1fr)_auto] items-start gap-x-2 px-1 py-3 transition-colors', active === row.id && 'bg-muted/60')
                      return (
                        <li key={row.id} onPointerEnter={() => setActive(row.id)} onPointerLeave={() => setActive(null)} onFocus={() => setActive(row.id)} onBlur={() => setActive(null)}>
                          {row.href ? (
                            <a href={row.href} className={cn(className, 'hover:bg-muted/40')}>
                              {body}
                            </a>
                          ) : (
                            <div className={className}>{body}</div>
                          )}
                        </li>
                      )
                    })}
                  </ol>
                  <div className="flex flex-wrap gap-x-6">
                    {rows.length > LARGEST_ROWS ? (
                      <button type="button" onClick={() => setOpen((value) => !value)} className={SHOW_MORE_CLASS} aria-expanded={open}>
                        {open ? <Trans>Arată mai puține</Trans> : <Trans>Arată toate cele {rows.length}</Trans>}
                      </button>
                    ) : null}
                    <Link to="/procurement/analytics" search={analyticsLink('contracte', year, { axis: 'inregistrari' })} className={SHOW_MORE_CLASS}>
                      <Trans>Toate contractele din {year}</Trans>
                    </Link>
                  </div>
                </>
              )
            }
          </Slot>
        </div>
      </div>
    </HomeBand>
  )
}

// ──────────────────────────────────────────────────────────── who buys ──

function buyerSegments(ranking: Ranking): readonly ShareSegment[] {
  return ranking.rows.map((row, rank) => ({ key: row.key, label: row.label, share: row.share ?? 0, className: rank < 2 ? 'bg-choropleth-5' : rank < 5 ? 'bg-choropleth-4' : 'bg-choropleth-3' }))
}

function BuyersBand({ year, read, national, trends }: { readonly year: number; readonly read: NationalRead | undefined; readonly national: ReadState<NationalRead>; readonly trends: ReadState<{ readonly buyers: Ranking; readonly buyersRest: number | null }> }) {
  const [buyers, setBuyers] = useState<Grain>('contracte')
  const contract = buyers === 'contracte'
  const ranking = contract ? trends.data?.buyers : read?.buyers.direct
  const state: ReadState<Ranking> = contract ? { data: trends.data?.buyers, isError: trends.isError, retry: trends.retry } : { data: read?.buyers.direct, isError: national.isError, retry: national.retry }
  const top = ranking ? ranking.rows.reduce((sum, row) => sum + (row.share ?? 0), 0) : null
  const two = ranking && ranking.rows.length >= 2 ? (ranking.rows[0]?.share ?? 0) + (ranking.rows[1]?.share ?? 0) : null
  // The shares are of what the server ranked by: said only of money when it ranked by money.
  const byValue = ranking?.rankedBy === 'value'
  return (
    <HomeBand id="cine-cumpara" labelledBy="procurement-redesign-buyers-title">
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        <div className="lg:sticky lg:top-20 lg:col-span-4 lg:self-start">
          <HubSectionHead
            titleId="procurement-redesign-buyers-title"
            title={
              <Trans>
                Instituțiile care
                <br />
                cumpără cel mai mult
              </Trans>
            }
            lede={
              ranking && two !== null && byValue ? (
                contract ? (
                  <>
                    <Trans>
                      Primii doi cumpărători au atribuit {percentText(two, 0)} din valoarea contractelor din {year}.
                    </Trans>{' '}
                    <ProvisionalMark plain />
                  </>
                ) : (
                  <Trans>
                    Primii 10 cumpărători fac {percentText(top ?? 0)} din valoarea achizițiilor directe din {year}.
                  </Trans>
                )
              ) : undefined
            }
          />
        </div>
        <div className="lg:col-span-7 lg:col-start-6" data-reveal>
          {grainToggle(t`Banii din`, buyers, setBuyers, { contracte: t`Contracte`, directe: t`Achiziții directe` })}
          <div className="mt-3">
            <Slot state={state} pending={<PendingRows plain className="mt-12" shape="party" rows={10} />}>
              {(data) => (
                <>
                  {data.rankedBy === 'value' && top !== null ? (
                    <ShareBar
                      key={buyers}
                      title={contract ? t`Valoarea contractelor din ${year}, pe cumpărători` : t`Valoarea achizițiilor directe din ${year}, pe cumpărători`}
                      segments={[...buyerSegments(data), { key: 'rest', label: t`celelalte instituții`, share: Math.max(1 - top, 0), className: REST_FILL }]}
                      groups={[
                        { key: 'top', label: t`primii 10 cumpărători`, share: top, className: 'bg-choropleth-5' },
                        { key: 'rest', label: t`celelalte instituții`, share: Math.max(1 - top, 0), className: REST_FILL },
                      ]}
                    />
                  ) : null}
                  <PartyRows plain key={`rows-${buyers}`} className="mt-5" ranking={data} grain={contract ? 'contract' : 'direct'} kind="authority" year={year} />
                </>
              )}
            </Slot>
          </div>
          <AnalyticsLink search={analyticsLink(buyers, year, { axis: 'cumparator', level: 'cui' }, { masura: 'lei' })}>
            <Trans>Toți cumpărătorii</Trans>
          </AnalyticsLink>
        </div>
      </div>
    </HomeBand>
  )
}

// ─────────────────────────────────────────────────────────── who sells ──

type SellersData = NonNullable<ReturnType<typeof useSellers>['data']>

function SellersBand({ year, national, sellers }: { readonly year: number; readonly national: ReadState<NationalRead>; readonly sellers: ReadState<SellersData> }) {
  const [view, setView] = useState<Grain>('contracte')
  const concentration = useDirectConcentration(year, view === 'directe')
  const shares = sellers.data?.shares
  return (
    <HomeBand id="cine-vinde" labelledBy="procurement-redesign-sellers-title">
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        <div className="lg:sticky lg:top-20 lg:col-span-4 lg:self-start">
          <HubSectionHead
            titleId="procurement-redesign-sellers-title"
            title={
              <Trans>
                Firmele care
                <br />
                vând statului
              </Trans>
            }
            lede={
              view === 'contracte' ? (
                shares && shares.joint > 0 ? (
                  <>
                    <Trans>
                      {percentText(shares.joint, 0)} din valoarea contractelor din {year} a fost câștigată de firme în asociere.
                    </Trans>{' '}
                    <ProvisionalMark plain />
                  </>
                ) : undefined
              ) : concentration.data?.top5 != null && concentration.data.firms !== null ? (
                <Trans>
                  Primele 5 firme fac {percentText(concentration.data.top5)} din valoarea achizițiilor directe din {year}, împărțită între {countText(concentration.data.firms)} de firme.
                </Trans>
              ) : undefined
            }
          />
        </div>
        <div className="lg:col-span-7 lg:col-start-6" data-reveal>
          <div className="flex flex-wrap items-center justify-between gap-3">
            {grainToggle(t`Banii din`, view, setView, { contracte: t`Contracte`, directe: t`Achiziții directe` })}
            <HubInfoNote>
              <p>
                <Trans>SEAP publică valoarea întreagă a unui contract câștigat în asociere, nu partea fiecărei firme: suma nu intră în totalul niciunei firme.</Trans>
              </p>
              <p>
                <Trans>Furnizorii nenumiți sunt cei pe care platforma nu îi poate numi (persoane fizice sau fără cod public).</Trans>
              </p>
            </HubInfoNote>
          </div>
          <div className="mt-3">
            {view === 'contracte' ? (
              <Slot state={sellers} pending={<PendingRows plain className="mt-12" shape="party" rows={10} />}>
                {(data) => (
                  <>
                    <ShareBar
                      title={t`Valoarea contractelor din ${year}, după cine le-a câștigat`}
                      segments={[
                        { key: 'joint', label: t`firme în asociere`, share: data.shares.joint, className: UNATTRIBUTED_FILL },
                        { key: 'top', label: t`primele 10 firme care au câștigat singure`, share: data.shares.top, className: 'bg-choropleth-5' },
                        { key: 'others', label: t`celelalte firme care au câștigat singure`, share: data.shares.others, className: 'bg-choropleth-3' },
                        { key: 'withheld', label: t`furnizori nenumiți`, share: data.shares.withheld, className: REST_FILL },
                      ]}
                      groups={[
                        { key: 'joint', label: t`în asociere`, share: data.shares.joint, className: UNATTRIBUTED_FILL },
                        { key: 'top', label: t`primele 10 firme, singure`, share: data.shares.top, className: 'bg-choropleth-5' },
                        { key: 'others', label: t`celelalte firme, singure`, share: data.shares.others, className: 'bg-choropleth-3' },
                        { key: 'withheld', label: t`furnizori nenumiți`, share: data.shares.withheld, className: REST_FILL },
                      ]}
                    />
                    <PartyRows plain className="mt-5" ranking={data.ranking} grain="contract" kind="supplier" year={year} />
                  </>
                )}
              </Slot>
            ) : (
              <Slot state={national} pending={<PendingRows plain className="mt-12" shape="party" rows={10} />}>
                {(data) =>
                  data.directSellers ? (
                    <>
                      {concentration.data?.top1 != null && concentration.data.top5 !== null ? (
                        <ShareBar
                          title={t`Valoarea achizițiilor directe din ${year}, pe firme`}
                          segments={[
                            { key: 'top1', label: t`prima firmă`, share: concentration.data.top1, className: 'bg-choropleth-5' },
                            { key: 'top5', label: t`următoarele patru`, share: Math.max(concentration.data.top5 - concentration.data.top1, 0), className: 'bg-choropleth-4' },
                            { key: 'rest', label: t`celelalte firme`, share: Math.max(1 - concentration.data.top5, 0), className: REST_FILL },
                          ]}
                          groups={[
                            { key: 'top5', label: t`primele 5 firme`, share: concentration.data.top5, className: 'bg-choropleth-5' },
                            { key: 'rest', label: t`celelalte firme`, share: Math.max(1 - concentration.data.top5, 0), className: REST_FILL },
                          ]}
                        />
                      ) : (
                        <div className="h-[5.75rem]" aria-hidden="true" />
                      )}
                      <PartyRows plain className="mt-5" ranking={data.directSellers} grain="direct" kind="supplier" year={year} />
                    </>
                  ) : (
                    <p className="border-y py-4 text-sm text-muted-foreground">{daSuppliersUnavailableText()}</p>
                  )
                }
              </Slot>
            )}
          </div>
          <AnalyticsLink search={analyticsLink(view, year, { axis: 'furnizor', level: 'cui' }, { masura: 'lei' })}>
            <Trans>Toate firmele</Trans>
          </AnalyticsLink>
        </div>
      </div>
    </HomeBand>
  )
}

// ──────────────────────────────────────────────────────── how it's bought ──

function procedureGroups(): readonly ProcedureGroup[] {
  return [
    { key: 'deschisa', label: t`Licitație deschisă`, className: 'bg-choropleth-5', holds: (procedure) => procedure.startsWith('licitatie deschisa') },
    { key: 'simplificata', label: t`Procedură simplificată`, className: 'bg-choropleth-3', holds: (procedure) => procedure.startsWith('procedura simplificata') },
    { key: 'fara-anunt', label: t`Negociere fără anunț prealabil`, className: 'bg-foreground/75', holds: (procedure) => procedure === 'negociere fara publicare prealabila' },
    { key: 'alte', label: t`Alte proceduri`, className: 'bg-muted-foreground/30', holds: () => true },
  ]
}

function bandLabel(band: { readonly min: number; readonly max: number | null }): string {
  if (band.min === 0 && band.max !== null) return t`sub ${countText(band.max)} lei`
  if (band.max === null) return t`peste ${countText(band.min)} lei`
  return t`${countText(band.min)} – ${countText(band.max)} lei`
}

function HowBand({ year, trends, bands, floor }: { readonly year: number; readonly trends: ReadState<{ readonly procedures: Parameters<typeof ProcedureYears>[0]['years'] }>; readonly bands: ReadState<readonly ValueBand[]>; readonly floor: string | null | undefined }) {
  const groups = procedureGroups()
  // From the first year the contract figures compare with themselves (the API's floor).
  const from = comparableFromOf(POPULATIONS.contracte, floor)
  const years = (trends.data?.procedures ?? []).filter((row) => row.year >= from)
  const last = years[years.length - 1]
  const shareOf = (holds: (procedure: string) => boolean) => (last && last.total > 0 ? last.rows.filter((row) => holds(row.key.trim().toLowerCase())).reduce((sum, row) => sum + row.count, 0) / last.total : null)
  const open = groups[0] ? shareOf(groups[0].holds) : null
  const unpublished = groups[2] ? shareOf(groups[2].holds) : null
  const linked = takesFilter('directe', 'valoare')
  return (
    <HomeBand id="cum" labelledBy="procurement-redesign-how-title">
      <HubSectionHead
        titleId="procurement-redesign-how-title"
        title={<Trans>Cum se cumpără</Trans>}
        lede={
          open !== null && unpublished !== null ? (
            <Trans>
              {percentText(open, 0)} din contractele din {year} au fost atribuite prin licitație deschisă, {percentText(unpublished, 0)} prin negociere fără anunț prealabil.
            </Trans>
          ) : undefined
        }
      />
      <div className="mt-8 grid grid-cols-1 gap-x-8 gap-y-12 lg:grid-cols-12">
        <div className="lg:col-span-6" data-reveal>
          <p className={HUB_CAPTION_CLASS}>
            <Trans>Contractele, pe tip de procedură, an de an</Trans>
          </p>
          <div className="mt-3">
            <Slot state={trends} pending={<ChartPending className="h-64" />}>
              {() => (
                <>
                  <ProcedureYears years={years} groups={groups} lead="fara-anunt" />
                  <p className="mt-3 text-xs text-muted-foreground">
                    <Trans>Pondere din numărul contractelor fiecărui an. În dreapta: negocierea fără anunț prealabil.</Trans>
                  </p>
                </>
              )}
            </Slot>
          </div>
        </div>
        <div className="lg:col-span-5 lg:col-start-8" data-reveal>
          <div className="flex items-start justify-between gap-3">
            <p className={HUB_CAPTION_CLASS}>
              <Trans>Cât de mari sunt achizițiile directe, {year}</Trans>
            </p>
            <HubInfoNote>
              <p>
                <Trans>Achizițiile directe sunt cumpărături sub pragurile legii, făcute fără licitație. Valori fără TVA; ponderile sunt din achizițiile care au o valoare publicată.</Trans>
              </p>
            </HubInfoNote>
          </div>
          <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1.5 text-xs text-muted-foreground">
            <LegendMark className="bg-muted-foreground/60">{t`din numărul achizițiilor`}</LegendMark>
            <LegendMark className="bg-primary">{t`din valoarea lor`}</LegendMark>
          </div>
          <div className="mt-3">
            <Slot state={bands} pending={<ChartPending className="h-64" />}>
              {(data) => (
                <ol className="divide-y divide-border/70 border-y border-border/70">
                  {data.map((band) => {
                    const body = (
                      <>
                        <span className="flex items-baseline justify-between gap-3 text-sm text-foreground">
                          <span className="group-hover:underline group-hover:underline-offset-4">{bandLabel(band)}</span>
                          <span className="text-xs tabular-nums text-muted-foreground">{moneyText(band.value)}</span>
                        </span>
                        <PairedShare count={band.countShare} value={band.valueShare} />
                      </>
                    )
                    return (
                      <li key={band.min}>
                        {linked ? (
                          <Link
                            to="/procurement/analytics"
                            search={analyticsLink('directe', year, { axis: 'inregistrari' }, { valoare: { min: band.min, max: band.max === null ? null : band.max - 0.01 } })}
                            className="group block px-1 py-2.5 transition-colors hover:bg-muted/40"
                          >
                            {body}
                          </Link>
                        ) : (
                          <div className="px-1 py-2.5">{body}</div>
                        )}
                      </li>
                    )
                  })}
                </ol>
              )}
            </Slot>
          </div>
        </div>
      </div>
    </HomeBand>
  )
}

// ──────────────────────────────────────────────────────────── the months ──

function MonthsBand({ year, trends, cutoff, cutoffKnown }: { readonly year: number; readonly trends: ReadState<{ readonly months: Parameters<typeof monthGrid>[0] }>; readonly cutoff: string | null; readonly cutoffKnown: boolean }) {
  const grid = trends.data && cutoffKnown ? monthGrid(trends.data.months, cutoff) : null
  const { i18n } = useLingui()
  const months = new Intl.DateTimeFormat(i18n.locale === 'en' ? 'en' : 'ro', { month: 'long', timeZone: 'UTC' })
  const peak = grid ? grid.peaks.indexOf(Math.max(...grid.peaks)) : -1
  const peakYears = grid && peak >= 0 ? (grid.peaks[peak] ?? 0) : 0
  const peakName = peak >= 0 ? months.format(new Date(Date.UTC(2024, peak, 1))) : ''
  return (
    <HomeBand id="in-timp" labelledBy="procurement-redesign-months-title">
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        <div className="lg:sticky lg:top-20 lg:col-span-4 lg:self-start">
          <HubSectionHead
            titleId="procurement-redesign-months-title"
            title={
              <Trans>
                Achizițiile directe,
                <br />
                lună de lună
              </Trans>
            }
            lede={
              grid && peakYears > 1 ? (
                <Trans>
                  În {peakYears} din {grid.completeYears} ani, luna cu cele mai mari achiziții directe a fost {peakName}.
                </Trans>
              ) : undefined
            }
          />
        </div>
        <div className="lg:col-span-7 lg:col-start-6" data-reveal>
          <p className={HUB_CAPTION_CLASS}>
            <Trans>Valoarea achizițiilor directe pe luni, lei, fără TVA</Trans>
          </p>
          <div className="mt-1">
            {grid ? <MonthHeat grid={grid} cutoff={cutoff} /> : trends.isError ? <HubLoadError onRetry={trends.retry} /> : <ChartPending className="mt-10 h-72" />}
          </div>
          <AnalyticsLink search={analyticsLink('directe', year, { axis: 'timp', bucket: 'month' })}>
            <Trans>Lunile din {year}, în analize</Trans>
          </AnalyticsLink>
        </div>
      </div>
    </HomeBand>
  )
}
