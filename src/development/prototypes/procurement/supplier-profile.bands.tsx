import { useState } from 'react'
import { Link, type LinkOptions } from '@tanstack/react-router'
import { t } from '@lingui/core/macro'
import { Trans, useLingui } from '@lingui/react/macro'
import { ArrowUpRight } from 'lucide-react'
import { useInView } from 'react-intersection-observer'
import { IndicatorToggle } from '@/components/landing-skin/indicator-toggle'
import { CountyRows, ProcedureRows } from '@/features/procurement/components/profile/profile-rows'
import { AwardRecordList, RecordList } from '@/features/procurement/components/supplier/supplier-rows'
import { useProcurementSupplierAwardTotals } from '@/features/procurement/hooks/use-procurement-supplier'
import { takesFilter } from '@/features/procurement/lib/analytics-model'
import { allCategoriesText } from '@/features/procurement/lib/buyer-text'
import type { CaServedText } from '@/features/procurement/lib/contract-award-model'
import { caTotalText } from '@/features/procurement/lib/contract-award-text'
import { categoryOfCode, type CategoryFigure } from '@/features/procurement/lib/home-categories'
import { contractsCount, countText, directPurchasesCount, moneyText, monthText, percentText } from '@/features/procurement/lib/home-format'
import { supplierCountySearch } from '@/features/procurement/lib/home-links'
import { DIRECT_COMPARABLE_FROM, type RecentRecord } from '@/features/procurement/lib/home-model'
import { periodLinkSearch } from '@/features/procurement/lib/profile-period'
import { periodText } from '@/features/procurement/lib/profile-period-text'
import type { SupplierView } from '@/features/procurement/lib/supplier-model'
import { contractsClippedText, contractsStateText, partnersLede, whereLede } from '@/features/procurement/lib/supplier-text'
import { HubLoadError, HubPending } from '@/features/statistics/components/hub/hub-chrome'
import { HubCountyBand, type HubCountyBandDefinition } from '@/features/statistics/components/hub/hub-county-band'
import { ROMANIA_COUNTIES, countyNameRo } from '@/lib/territory-counties'
import { cn, getUserLocale } from '@/lib/utils'
import type { ProcurementSupplierGrain } from '@/schemas/procurement-supplier'
import type { StatisticsHubCountyLayer } from '@/schemas/statistics'
import { VALUE_BANDS, VALUE_BANDS_FROM, useSupplierValueBands, type SupplierTimeline, type ValueBandKey } from './supplier-profile.data'
import { analyticsLinkOf, exactPrefixOf, readableCui } from './supplier-profile.links'
import { AnalyticsLink, Band, CAPTION_CLASS, CONTRACT_FILL, DIRECT_FILL, EMPTY_CLASS, FillRows, OUT_LINK_CLASS, QUIET_LINK_CLASS, QUIET_NOTE_CLASS, ShareStrip, Stat, type StripSegment } from './supplier-profile.parts'

/**
 * The bands after the clients: how the firm gets its sales (the two routes
 * side by side, the awards by procedure, the direct purchases by size), what
 * it sells, where its buyers are, with whom it wins, the largest records, and
 * the firm last. Each keeps its caveats behind the one marker in its title,
 * and its rows open the analysis on their own question (`supplier-profile.links.ts`).
 */

/** Two columns of rows on a wide screen, the rows kept whole. */
const COLUMNS = 'lg:columns-2 lg:gap-12 [&>li]:break-inside-avoid'
const CATEGORIES_SHOWN = 8

interface ReadState<T> {
  readonly data: T | undefined
  readonly isError: boolean
  readonly retry: () => void
}

function GrainToggle({ value, onChange }: { readonly value: ProcurementSupplierGrain; readonly onChange: (value: ProcurementSupplierGrain) => void }) {
  return (
    <IndicatorToggle
      label={t`Arată`}
      options={[
        { key: 'directe', label: t`Achiziții directe` },
        { key: 'contracte', label: t`Contracte` },
      ]}
      value={value}
      onChange={onChange}
    />
  )
}

// ─────────────────────────────────────────────────────── how it sells ──

function bandLabel(key: ValueBandKey): string {
  const labels: Record<ValueBandKey, string> = {
    b0: t`sub 1.000 lei`,
    b1: t`1.000 – 9.999 lei`,
    b2: t`10.000 – 49.999 lei`,
    b3: t`50.000 – 99.999 lei`,
    b4: t`100.000 – 249.999 lei`,
    b5: t`250.000 lei și peste`,
  }
  return labels[key]
}

type BandMeasure = 'numar' | 'lei'

/** A row's name as a link: the row's own words, underlined on a pointer. */
const ROW_NAME_LINK = 'rounded-[1px] underline decoration-border underline-offset-4 transition-colors hover:decoration-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring'

function boundsOf(key: ValueBandKey): { readonly min: number | null; readonly max: number | null } {
  const band = VALUE_BANDS.find((item) => item.key === key)
  return { min: band?.min ?? null, max: band?.max ?? null }
}

/** A share in whole percent; a part under one percent says so, never „0%”. */
function shareText(fraction: number): string | null {
  if (fraction <= 0) return null
  return fraction < 0.01 ? t`sub 1%` : percentText(fraction, 0)
}

/**
 * The period's direct purchases by the size of each one: where the firm's sales sit, from the small routine ones to the
 * largest. Read late and alone — when the block nears the screen and the page's other reads are done (`quiet`) — since its
 * row filters are slow for a large firm and the API queues one reader's requests.
 */
function ValueBands({ view, quiet }: { readonly view: SupplierView; readonly quiet: boolean }) {
  const [measure, setMeasure] = useState<BandMeasure>('numar')
  const { ref, inView } = useInView({ triggerOnce: true, rootMargin: '300px 0px' })
  const query = useSupplierValueBands(inView && quiet ? { cui: view.cui, period: view.period } : null)
  const bands = { data: query.data, isError: query.isError, retry: () => void query.refetch() }
  const head = (
    <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
      <h3 className={CAPTION_CLASS}>
        <Trans>Achiziții directe, după mărimea fiecăreia</Trans>
      </h3>
      <IndicatorToggle
        label={t`Măsurat în`}
        options={[
          { key: 'numar', label: t`Număr` },
          { key: 'lei', label: t`Lei` },
        ]}
        value={measure}
        onChange={setMeasure}
      />
    </div>
  )
  if (bands.isError && !bands.data) {
    return (
      <div ref={ref}>
        {head}
        <div className="mt-3">
          <HubLoadError onRetry={bands.retry} />
        </div>
      </div>
    )
  }
  if (!bands.data) {
    return (
      <div ref={ref}>
        {head}
        <HubPending className="mt-3" rows={VALUE_BANDS.length} />
      </div>
    )
  }
  const counted = bands.data.reduce((sum, band) => sum + band.count, 0)
  const money = bands.data.reduce((sum, band) => sum + band.value, 0)
  const unvalued = Math.max(0, (view.direct.count ?? 0) - counted)
  const top = Math.max(1, ...bands.data.map((band) => (measure === 'numar' ? band.count : band.value)))
  return (
    <div ref={ref}>
      {head}
      <FillRows
        className="mt-3"
        label={t`Achizițiile directe pe benzi de valoare`}
        rows={[
          ...bands.data.map((band) => ({
            key: band.key,
            label:
              band.count > 0 ? (
                <AnalyticsLink
                  search={analyticsLinkOf({ tip: 'directe', furnizor: view.cui, period: view.period, valoare: boundsOf(band.key), dupa: 'inregistrari' })}
                  hint={t`achizițiile directe de această mărime de la firmă, în analiză`}
                  kind="value-band"
                  className={ROW_NAME_LINK}
                >
                  {bandLabel(band.key)}
                </AnalyticsLink>
              ) : (
                bandLabel(band.key)
              ),
            fraction: (measure === 'numar' ? band.count : band.value) / top,
            figure: measure === 'numar' ? countText(band.count) : band.value > 0 ? moneyText(band.value) : '—',
            meta:
              measure === 'numar'
                ? [counted > 0 ? shareText(band.count / counted) : null, band.value > 0 ? moneyText(band.value) : null].filter(Boolean).join(' · ')
                : [money > 0 ? shareText(band.value / money) : null, band.count > 0 ? directPurchasesCount(band.count) : null].filter(Boolean).join(' · '),
          })),
          ...(unvalued > 0 ? [{ key: 'unvalued', label: t`fără valoare numărată`, fraction: measure === 'numar' ? unvalued / top : null, figure: measure === 'numar' ? countText(unvalued) : '—' }] : []),
        ]}
      />
    </div>
  )
}

/** The awards by procedure, by number: the analysis's own count of the period, said with its own total. */
function ProcedureMix({ view, timeline }: { readonly view: SupplierView; readonly timeline: ReadState<SupplierTimeline> }) {
  const period = periodText(view.period)
  const mix = timeline.data?.procedures
  // No procedure counted in a period whose awards are not published (before the floor), or only partly (cut by it): said as that, never as none.
  const unpublished = view.awardsState === 'before-floor' ? contractsStateText(view) : contractsClippedText(view)
  return (
    <div>
      <h3 className={CAPTION_CLASS}>{mix && mix.served && mix.total > 0 ? <Trans>Contracte, după procedură: {contractsCount(mix.total)} numărate</Trans> : <Trans>Contracte, după procedură</Trans>}</h3>
      <div className="mt-3">
        {timeline.isError && !timeline.data ? (
          <HubLoadError onRetry={timeline.retry} />
        ) : !mix ? (
          <HubPending rows={4} />
        ) : !mix.served ? (
          // An abstained answer's empty buckets are no answer: unknown, never „none".
          <p className={EMPTY_CLASS}>
            <Trans>Procedura contractelor nu este disponibilă acum pentru {period}.</Trans>
          </p>
        ) : mix.total === 0 && unpublished !== null ? (
          <p className={EMPTY_CLASS}>{unpublished}</p>
        ) : (
          <>
            <ProcedureRows procedures={mix.rows} unlisted={mix.unlisted} empty={t`Niciun contract numărat pe proceduri în ${period}.`} />
            {mix.total > 0 && unpublished !== null ? <p className={cn('mt-2', QUIET_NOTE_CLASS)}>{unpublished}</p> : null}
          </>
        )}
      </div>
    </div>
  )
}

export function HowBand({ view, timeline }: { readonly view: SupplierView; readonly timeline: ReadState<SupplierTimeline> }) {
  const period = periodText(view.period)
  const hasDirect = (view.direct.count ?? 0) > 0
  const awardsText = contractsStateText(view) ?? contractsClippedText(view)
  const { contracts } = view
  return (
    <Band
      id="cum"
      title={<Trans>Cum ajunge la contracte</Trans>}
      note={
        <>
          <p>
            <Trans>Achiziție directă: instituția alege firma și cumpără fără licitație, pentru sume sub pragurile legii. Valorile sunt fără TVA.</Trans>
          </p>
          <p>
            <Trans>
              Contract prin procedură: instituția anunță ce cumpără și alege dintre oferte. Negocierea fără anunț prealabil e excepția. Cele două numere nu se adună: o achiziție directă și un
              contract nu sunt același lucru.
            </Trans>
          </p>
          <p>
            <Trans>
              Procedurile sunt numărate de analiza SEAP, pe contractele pe care le are în perioadă; numărul lor poate diferi de cel al contractelor din lista firmei. Benzile de mărime sunt rotunde,
              nu pragurile legii, care diferă pe ani și pe tipuri de cumpărături.
            </Trans>
          </p>
        </>
      }
    >
      <div className="grid grid-cols-1 gap-x-12 gap-y-8 sm:grid-cols-2">
        <Stat
          ink={DIRECT_FILL}
          value={view.direct.count === null ? '—' : countText(view.direct.count)}
          label={<Trans>achiziții directe, {period}</Trans>}
          notes={[
            hasDirect && view.direct.value !== null ? t`${moneyText(view.direct.value)}, fără TVA` : null,
            t`fără licitație`,
            hasDirect ? (
              <AnalyticsLink key="link" search={analyticsLinkOf({ tip: 'directe', furnizor: view.cui, period: view.period, dupa: 'inregistrari' })} hint={t`achizițiile directe de la firmă din perioadă, în analiză`} kind="how-direct" className={cn('mt-1', QUIET_LINK_CLASS)}>
                <Trans>Vezi achizițiile directe</Trans>
                <ArrowUpRight className="size-3" aria-hidden="true" />
              </AnalyticsLink>
            ) : null,
          ]}
        />
        <Stat
          ink={CONTRACT_FILL}
          value={view.contractsUnavailable ? '—' : countText(contracts.count)}
          label={<Trans>contracte câștigate prin procedură, {period}</Trans>}
          notes={[
            view.contractsUnavailable ? (view.awardsState === 'pending' ? t`se citesc` : awardsText) : null,
            contracts.together > 0 ? (contracts.complete ? t`${contracts.together} în asociere` : t`cel puțin ${contracts.together} în asociere`) : null,
            !view.contractsUnavailable && contracts.count > 0 ? t`${contracts.valued} cu valoare publicată` : null,
            !view.contractsUnavailable && contracts.count > 0 ? (
              <AnalyticsLink key="link" search={analyticsLinkOf({ tip: 'contracte', furnizor: view.cui, period: view.period, dupa: 'inregistrari' })} hint={t`contractele câștigate de firmă în perioadă, în analiză; acordurile-cadru sunt numărate separat acolo`} kind="how-contracts" className={cn('mt-1', QUIET_LINK_CLASS)}>
                <Trans>Vezi contractele</Trans>
                <ArrowUpRight className="size-3" aria-hidden="true" />
              </AnalyticsLink>
            ) : null,
          ]}
        />
      </div>
      <div className="mt-10 grid grid-cols-1 gap-10 lg:grid-cols-2 lg:gap-12">
        {(view.direct.valued ?? 0) >= VALUE_BANDS_FROM ? <ValueBands view={view} quiet={(timeline.data !== undefined || timeline.isError) && view.awardsState !== 'pending'} /> : null}
        <ProcedureMix view={view} timeline={timeline} />
      </div>
    </Band>
  )
}

// ───────────────────────────────────────────────────── what it sells ──

const STRIP_CATEGORIES = 5

export function WhatBand({ view, choice, onChoice }: { readonly view: SupplierView; readonly choice: ProcurementSupplierGrain; readonly onChoice: (choice: ProcurementSupplierGrain) => void }) {
  const { i18n } = useLingui()
  const [all, setAll] = useState(false)
  const grain = choice === 'directe' ? 'direct' : 'contract'
  const rows: readonly CategoryFigure[] = grain === 'contract' ? view.categories.contract : view.categories.direct
  const shown = all ? rows : rows.slice(0, CATEGORIES_SHOWN)
  const both = (view.direct.count ?? 0) > 0 && view.contracts.count > 0
  const period = periodText(view.period)
  // The strip follows what the rows measure: the money of the direct purchases, the number of the awards read.
  const total = grain === 'contract' ? view.contracts.scanned : null
  const fractionOf = (row: CategoryFigure) => (grain === 'contract' ? (total ? row.count / total : 0) : (row.share ?? 0))
  const top = rows.filter((row) => fractionOf(row) > 0).slice(0, STRIP_CATEGORIES)
  const rest = Math.max(0, 1 - top.reduce((sum, row) => sum + fractionOf(row), 0))
  const strip: StripSegment[] = [
    ...top.map((row) => ({ key: row.category.key, label: i18n._(row.category.label), fraction: fractionOf(row), figure: percentText(fractionOf(row), 0) })),
    ...(rest > 0.005 ? [{ key: 'rest', label: t`Restul`, fraction: rest, figure: percentText(rest, 0), rest: true }] : []),
  ]
  const tip = grain === 'contract' ? 'contracte' : 'directe'
  const records = total ?? rows.reduce((sum, row) => sum + row.count, 0)
  const topRow = Math.max(1, ...rows.map((row) => (grain === 'contract' ? row.count : (row.value ?? 0))))
  return (
    <Band
      id="ce"
      title={<Trans>Ce vinde</Trans>}
      aside={both ? <GrainToggle value={choice} onChange={onChoice} /> : null}
      analysis={
        rows.length > 0
          ? {
              search: analyticsLinkOf({ tip, furnizor: view.cui, period: view.period, dupa: 'categorie' }),
              hint: grain === 'contract' ? t`contractele firmei pe diviziuni CPV, în analiză` : t`achizițiile directe de la firmă pe diviziuni CPV, în analiză`,
              kind: 'band-what',
            }
          : undefined
      }
      note={
        grain === 'direct' ? (
          <p>
            <Trans>Categoriile adună codurile CPV ale achizițiilor directe; valorile sunt fără TVA.</Trans>
          </p>
        ) : (
          <p>
            {view.contracts.complete ? (
              <Trans>Categoriile numără contractele după codul lor CPV, și pe cele câștigate în asociere. Valorile contractelor nu se adună aici.</Trans>
            ) : (
              <Trans>Categoriile numără cele mai mari {view.contracts.scanned} contracte ale perioadei după codul lor CPV, și pe cele câștigate în asociere.</Trans>
            )}
          </p>
        )
      }
    >
      {rows.length === 0 ? (
        <p className={EMPTY_CLASS}>
          {grain === 'direct' ? <Trans>Nicio achiziție directă în {period}.</Trans> : (contractsStateText(view) ?? contractsClippedText(view) ?? <Trans>Niciun contract în {period}.</Trans>)}
        </p>
      ) : (
        <>
          {strip.length > 1 ? (
            <div className="mb-8 max-w-4xl">
              <span className={CAPTION_CLASS}>{grain === 'direct' ? <Trans>Valoarea achizițiilor directe, pe categorii, {period}</Trans> : <Trans>Contractele, pe categorii, {period}</Trans>}</span>
              <ShareStrip className="mt-3" segments={strip} label={t`Împărțirea pe categorii`} />
            </div>
          ) : null}
          <FillRows
            className={COLUMNS}
            label={t`Categoriile, de la cea mai mare`}
            rows={shown.map((row) => {
              const share = grain === 'contract' ? (records > 0 ? row.count / records : null) : row.share
              const counted = grain === 'contract' ? contractsCount(row.count) : directPurchasesCount(row.count)
              // Only a category that is one CPV code can be asked of the analysis; the others stay without a link.
              const prefix = exactPrefixOf(row.category)
              const own = prefix ? analyticsLinkOf({ tip, furnizor: view.cui, cpv: prefix, period: view.period, dupa: 'inregistrari' }) : null
              const others = prefix ? analyticsLinkOf({ tip, cpv: prefix, period: view.period, dupa: 'firma' }) : null
              return {
                key: row.category.key,
                label: i18n._(row.category.label),
                fraction: grain === 'contract' ? row.count / topRow : row.value === null ? null : row.value / topRow,
                // No published money is unknown, never 0 lei.
                figure: grain === 'contract' ? counted : row.value !== null ? moneyText(row.value) : '—',
                meta: (
                  <>
                    {[share !== null ? percentText(share) : null, grain === 'contract' ? null : counted].filter(Boolean).join(' · ')}
                    {own || others ? (
                      <span className="mt-1 flex flex-wrap gap-x-4 gap-y-1">
                        {own ? (
                          <AnalyticsLink search={own} hint={t`ce a vândut firma în această categorie, în analiză`} kind="category-own" className={QUIET_LINK_CLASS}>
                            <Trans>ale firmei</Trans>
                            <ArrowUpRight className="size-3" aria-hidden="true" />
                          </AnalyticsLink>
                        ) : null}
                        {others ? (
                          <AnalyticsLink search={others} hint={t`firmele care vând în această categorie, în analiză`} kind="category-others" className={QUIET_LINK_CLASS}>
                            <Trans>cine mai vinde</Trans>
                            <ArrowUpRight className="size-3" aria-hidden="true" />
                          </AnalyticsLink>
                        ) : null}
                      </span>
                    ) : null}
                  </>
                ),
              }
            })}
          />
          {rows.length > CATEGORIES_SHOWN ? (
            <button type="button" onClick={() => setAll((value) => !value)} aria-expanded={all} className="mt-3 inline-flex min-h-11 items-center text-sm font-medium text-foreground underline underline-offset-4 sm:min-h-0">
              {all ? <Trans>Arată mai puține</Trans> : allCategoriesText(rows.length)}
            </button>
          ) : null}
        </>
      )}
    </Band>
  )
}

// ──────────────────────────────────────────────────── where they are ──

/** Fewer counties than this and a map of the country is mostly blank: the list alone says it. */
const MAP_FROM_COUNTIES = 12

function countyLayerOf(view: SupplierView): StatisticsHubCountyLayer {
  const valued = new Map(view.counties.flatMap((row) => (row.value !== null ? [[row.code, row.value] as const] : [])))
  // A county the ranking does not name sent no direct purchase to the firm in the period: zero, known. One named with no published value is hatched.
  const unvalued = new Set(view.counties.filter((row) => row.value === null).map((row) => row.code))
  return {
    code: `supplier-direct-${view.cui}-${view.period.from}`,
    period: null,
    unit: 'other',
    unitLabel: 'lei',
    values: ROMANIA_COUNTIES.filter((county) => !unvalued.has(county.code)).map((county) => ({ code: county.code, name: countyNameRo(county.code) ?? county.code, value: Math.round(valued.get(county.code) ?? 0) })),
    missingCounties: [...unvalued],
    national: null,
  }
}

export function WhereBand({ view }: { readonly view: SupplierView }) {
  const direct = view.countiesOf === 'direct'
  const period = periodText(view.period)
  const searchOf = direct || takesFilter('contracte', 'loc') ? (code: string) => supplierCountySearch(view.cui, code, view.period, direct ? 'direct' : 'contract') : undefined
  const mapped = direct && view.countiesRankedBy === 'value' && view.counties.filter((row) => (row.value ?? 0) > 0).length >= MAP_FROM_COUNTIES
  const definition: HubCountyBandDefinition = {
    legend: t`Achiziții directe de la firmă, ${period}, după județul instituției`,
    unit: t`lei`,
    digits: 0,
    ramp: 'steps',
    caveat: t`Valoarea achizițiilor directe de la firmă, fără TVA, după județul instituției care a cumpărat. Instituțiile centrale au sediul în București.`,
    source: null,
    open: t`Deschide achizițiile din județ`,
  }
  const countyLink = (code: string): LinkOptions => ({ to: '/procurement/analytics', search: supplierCountySearch(view.cui, code, view.period, 'direct') })
  const home = view.county ? view.counties.find((row) => row.code === view.county) : undefined
  return (
    <Band id="unde" title={<Trans>Unde sunt clienții</Trans>} lede={whereLede(view)}>
      {mapped ? (
        <>
          <HubCountyBand layer={countyLayerOf(view)} definition={definition} countyLink={countyLink} />
          {view.county ? (
            <p className={cn('mt-4', QUIET_NOTE_CLASS)}>
              {home?.share != null ? (
                <Trans>
                  Județul firmei: {countyNameRo(view.county) ?? view.county}, {percentText(home.share, 0)} din valoare.
                </Trans>
              ) : (
                <Trans>Județul firmei: {countyNameRo(view.county) ?? view.county}.</Trans>
              )}
            </p>
          ) : null}
        </>
      ) : (
        <div className="max-w-3xl">
          <span className={CAPTION_CLASS}>
            {!direct ? (
              view.contracts.complete ? (
                <Trans>Contractele, după județul instituției, {period}</Trans>
              ) : (
                <Trans>Cele mai mari {view.contracts.scanned} contracte, după județul instituției, {period}</Trans>
              )
            ) : view.countiesRankedBy === 'value' ? (
              <Trans>Banii achizițiilor directe, după județul instituției, {period}</Trans>
            ) : (
              <Trans>Achizițiile directe, după județul instituției, {period}</Trans>
            )}
          </span>
          <CountyRows
            className="mt-3"
            rows={view.counties}
            rankedBy={view.countiesRankedBy}
            home={view.county}
            homeLabel={t`județul firmei`}
            searchOf={searchOf}
            limit={12}
            empty={(view.direct.count ?? 0) > 0 ? t`Județul instituțiilor nu este publicat pentru achizițiile directe din ${period}.` : t`Județul instituțiilor nu este publicat pentru contractele citite.`}
          />
        </div>
      )}
    </Band>
  )
}

// ───────────────────────────────────────────────────────── with whom ──

export function PartnersBand({ view }: { readonly view: SupplierView }) {
  const { contracts } = view
  return (
    <Band
      id="cu-cine"
      title={<Trans>Cu cine câștigă</Trans>}
      lede={partnersLede(view)}
      note={
        <p>
          <Trans>
            Într-o asociere, câțiva câștigători semnează împreună un singur contract. SEAP publică valoarea întregului contract, nu partea fiecăruia, așa că totalurile în lei ale firmei lasă aceste
            contracte deoparte.
          </Trans>
        </p>
      }
    >
      <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:gap-8">
        <div className="lg:col-span-4">
          <Stat ink={CONTRACT_FILL} value={countText(contracts.together)} label={<Trans>contracte în asociere, {periodText(view.period)}</Trans>} notes={[contracts.complete ? null : t`dintre cele mai mari ${contracts.scanned} citite`]} />
        </div>
        <div className="min-w-0 lg:col-span-8">
          <span className={CAPTION_CLASS}>
            <Trans>Partenerii de asociere</Trans>
          </span>
          <FillRows
            className="mt-3"
            fill="bg-chart-2"
            label={t`Partenerii de asociere, după numărul de contracte împreună`}
            rows={contracts.partners.slice(0, 10).map((partner) => ({
              key: partner.key,
              // A supplier the API shows opens its own page; a company named from the register, its contracts in the analysis; anyone else stays a name.
              label:
                partner.link?.to === 'supplier' ? (
                  <Link to="/procurement/suppliers/$cui" params={{ cui: partner.link.code }} search={periodLinkSearch(view.period)} className={ROW_NAME_LINK}>
                    {partner.label}
                  </Link>
                ) : partner.link?.to === 'winner' && readableCui(partner.link.code) ? (
                  <AnalyticsLink
                    search={analyticsLinkOf({ tip: 'contracte', furnizor: partner.link.code, period: view.period, dupa: 'inregistrari' })}
                    hint={t`contractele câștigate de partener în perioadă, în analiză`}
                    kind="partner"
                    className={ROW_NAME_LINK}
                  >
                    {partner.label}
                  </AnalyticsLink>
                ) : (
                  partner.label
                ),
              meta: partner.buyers.slice(0, 2).join(' · '),
              fraction: partner.contracts / Math.max(1, ...contracts.partners.map((item) => item.contracts)),
              figure: contractsCount(partner.contracts),
            }))}
          />
        </div>
      </div>
    </Band>
  )
}

// ──────────────────────────────────────────────────────── the largest ──

export function LargestBand({
  view,
  direct,
  choice,
  onChoice,
}: {
  readonly view: SupplierView
  readonly direct: ReadState<readonly RecentRecord[]>
  readonly choice: ProcurementSupplierGrain
  readonly onChoice: (choice: ProcurementSupplierGrain) => void
}) {
  const { i18n } = useLingui()
  const grain = choice === 'directe' ? 'direct' : 'contract'
  const both = view.contracts.count > 0 && (view.direct.count ?? 0) > 0
  const period = periodText(view.period)
  const fallbackTitle = (record: { readonly cpvCode: string | null }) => (record.cpvCode ? i18n._(categoryOfCode(record.cpvCode).label) : null)
  return (
    <Band
      id="cele-mai-mari"
      title={<Trans>Cele mai mari din {period}</Trans>}
      aside={both ? <GrainToggle value={choice} onChange={onChoice} /> : null}
      note={
        grain === 'contract' ? (
          <>
            <p>
              <Trans>Valoarea e a întregului contract, atribuită, nu plătită; la un acord-cadru, cea maximă. Fiecare contract apare cu toți câștigătorii lui, așa cum îi arată sursa.</Trans>
            </p>
            <p>
              <Trans>Valoarea atribuită, modificările de preț și plafoanele acordurilor-cadru nu se adună între ele: un plafon este o valoare maximă, nu o sumă atribuită.</Trans>
            </p>
          </>
        ) : (
          <p>
            <Trans>Achizițiile directe cu cea mai mare valoare, fără TVA.</Trans>
          </p>
        )
      }
    >
      {grain === 'contract' ? (
        <LargestAwards view={view} fallbackTitle={fallbackTitle} />
      ) : direct.isError && !direct.data ? (
        <HubLoadError onRetry={direct.retry} />
      ) : direct.data ? (
        direct.data.length > 0 ? (
          <RecordList records={direct.data} cui={view.cui} fallbackTitle={fallbackTitle} className={COLUMNS} />
        ) : (
          <p className={EMPTY_CLASS}>
            <Trans>Nicio achiziție directă cu valoare publicată în {period}.</Trans>
          </p>
        )
      ) : (
        <HubPending rows={6} />
      )}
      {grain === 'direct' ? (
        <div className="mt-3 flex justify-end">
          <AnalyticsLink search={analyticsLinkOf({ tip: 'directe', furnizor: view.cui, period: view.period, dupa: 'inregistrari' })} hint={t`toate achizițiile directe de la firmă din perioadă, în analiză`} kind="largest-direct" className={OUT_LINK_CLASS}>
            <Trans>Toate achizițiile directe din {period}</Trans>
            <ArrowUpRight className="size-3.5" aria-hidden="true" />
          </AnalyticsLink>
        </div>
      ) : null}
    </Band>
  )
}

function LargestAwards({ view, fallbackTitle }: { readonly view: SupplierView; readonly fallbackTitle: (record: { readonly cpvCode: string | null }) => string | null }) {
  const unread = contractsStateText(view)
  const awards = view.awards
  const period = periodText(view.period)
  if (view.awardsState === 'pending') return <HubPending rows={6} />
  if (unread !== null || !awards) return <p className={EMPTY_CLASS}>{unread}</p>
  const clipped = contractsClippedText(view)
  return (
    <>
      <AwardTotals cui={view.cui} window={awards.window} />
      {view.contracts.largest.length > 0 ? (
        <AwardRecordList records={view.contracts.largest} fallbackTitle={fallbackTitle} className={COLUMNS} />
      ) : (
        <p className={EMPTY_CLASS}>{view.contracts.count > 0 ? <Trans>Niciun contract cu valoare publicată în {period}.</Trans> : <Trans>Niciun contract în {period}.</Trans>}</p>
      )}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
        <p className={cn('max-w-[70ch]', QUIET_NOTE_CLASS)}>
          {[clipped, view.contracts.undated > 0 ? t`${countText(view.contracts.undated)} dintre contractele firmei nu au dată de atribuire și nu apar în nicio perioadă.` : null].filter(Boolean).join(' ')}
        </p>
        {view.contracts.count > 0 ? (
          <AnalyticsLink search={analyticsLinkOf({ tip: 'contracte', furnizor: view.cui, period: view.period, dupa: 'inregistrari' })} hint={t`toate contractele câștigate de firmă în perioadă, în analiză`} kind="largest-contracts" className={OUT_LINK_CLASS}>
            <Trans>Toate contractele din {period}</Trans>
            <ArrowUpRight className="size-3.5" aria-hidden="true" />
          </AnalyticsLink>
        ) : null}
      </div>
    </>
  )
}

/**
 * The firm's contract-award money in the awards' window: awarded, price
 * changes and framework ceilings, each with the API's own label, side by side
 * and never added up (the band's marker says why).
 */
function AwardTotals({ cui, window }: { readonly cui: string; readonly window: { readonly from: string; readonly to: string | null } }) {
  const query = useProcurementSupplierAwardTotals(window.to !== null ? { cui, from: window.from, to: window.to } : null)
  const served = (text: CaServedText) => (getUserLocale() === 'en' ? text.en : text.ro)
  if (window.to === null) return null
  if (query.isPending) return <HubPending rows={1} className="mb-6" />
  if (query.isError || (query.data.kind === 'figures' && query.data.figures.length === 0)) {
    return (
      <p className="mb-6 text-sm text-muted-foreground">
        <Trans>Sumele în lei nu sunt disponibile acum.</Trans>
      </p>
    )
  }
  if (query.data.kind === 'withheld') {
    return (
      <p className="mb-6 border-y py-4 text-sm text-muted-foreground">
        <Trans>Totalurile în lei nu sunt publicate deocamdată pentru acest furnizor.</Trans>
      </p>
    )
  }
  if (query.data.figures.every((figure) => figure.recordCount === 0 && figure.sumLei === 0)) return null
  return (
    <dl className="mb-6 grid grid-cols-1 gap-4 border-y py-4 sm:grid-cols-3">
      {query.data.figures.map((figure) => (
        <div key={figure.valueKind}>
          <dt className="text-xs text-muted-foreground">{served(figure.label)}</dt>
          <dd className="mt-1 text-lg font-semibold tabular-nums text-foreground">{caTotalText(figure.sumLei, figure.valueKind === 'modification_change')}</dd>
        </div>
      ))}
    </dl>
  )
}

// ──────────────────────────────────────────────────────────── the firm ──

/** The firm's size and its history in SEAP, late, and the source, said once for the page. */
export function FirmBand({ view }: { readonly view: SupplierView }) {
  const cutoff = view.cutoff.direct
  const { company } = view
  const latest = company?.latest ?? null
  const facts = [
    view.firstYear !== null ? { term: t`Prima vânzare în SEAP`, value: view.firstYear === DIRECT_COMPARABLE_FROM ? t`${DIRECT_COMPARABLE_FROM} sau mai devreme` : String(view.firstYear) } : null,
    latest?.turnover != null ? { term: t`Cifra de afaceri, ${latest.fiscalYear}`, value: moneyText(latest.turnover) } : null,
    latest?.employees != null ? { term: t`Salariați, ${latest.fiscalYear}`, value: countText(latest.employees) } : null,
  ].filter((fact): fact is NonNullable<typeof fact> => fact !== null)
  return (
    <Band
      id="firma"
      last
      title={company ? <Trans>Firma</Trans> : <Trans>Despre date</Trans>}
      note={
        latest?.turnover != null ? (
          <p>
            <Trans>Cifra de afaceri e aici doar ca măsură a mărimii firmei. Nu o împărțim la vânzările către stat: un contract se întinde pe mai mulți ani, iar valoarea lui nu e o plată.</Trans>
          </p>
        ) : undefined
      }
      aside={
        company || view.registryFailed ? (
          <Link to="/companies/$cui" params={{ cui: view.cui }} className={OUT_LINK_CLASS}>
            <Trans>Profilul firmei</Trans>
            <ArrowUpRight className="size-3.5" aria-hidden="true" />
          </Link>
        ) : null
      }
    >
      {facts.length > 0 ? (
        <dl className="grid grid-cols-1 gap-x-12 gap-y-4 text-sm sm:grid-cols-2 lg:grid-cols-3">
          {facts.map((fact) => (
            <div key={fact.term} className="border-t pt-3">
              <dt className="text-muted-foreground">{fact.term}</dt>
              <dd className="mt-1 text-lg font-semibold tabular-nums text-foreground">{fact.value}</dd>
            </div>
          ))}
        </dl>
      ) : null}
      <p className={cn('max-w-[80ch]', facts.length > 0 && 'mt-8', QUIET_NOTE_CLASS)}>
        <Trans>
          Sursa: SEAP și e-licitatie.ro; registrul firmelor (ONRC, ANAF). Achizițiile directe sunt fără TVA și se compară între ani din {DIRECT_COMPARABLE_FROM}; valorile contractelor sunt atribuite, nu
          plăți.
        </Trans>{' '}
        {cutoff ? <Trans>Datele SEAP merg până în {monthText(cutoff)}.</Trans> : null}
      </p>
    </Band>
  )
}
