import { useMemo } from 'react'
import type { ReactNode } from 'react'
import { Link, type LinkOptions } from '@tanstack/react-router'
import { msg, t } from '@lingui/core/macro'
import { Trans, useLingui } from '@lingui/react/macro'
import { ArrowUpRight } from 'lucide-react'
import { IndicatorToggle } from '@/components/landing-skin/indicator-toggle'
import { MonoLabel } from '@/components/landing-skin/mono-label'
import { COMPANY_HUB_SNAPSHOT } from '@/features/private-companies/lib/hub-snapshot'
import { HubLoadError, HubSectionHead } from '@/features/statistics/components/hub/hub-chrome'
import { HubCountyBand, type HubCountyBandDefinition } from '@/features/statistics/components/hub/hub-county-band'
import { useLinkLanguage } from '@/lib/hooks/use-link-language'
import { ROMANIA_COUNTIES, countyNameRo } from '@/lib/territory-counties'
import type { ProcurementHomeMap } from '@/schemas/procurement-home'
import type { StatisticsHubCountyLayer } from '@/schemas/statistics'
import { frameworksCount } from '../../lib/buyer-text'
import { contractsCount } from '../../lib/home-format'
import { perResidents, type NationalRead } from '../../lib/home-model'
import { countyLede } from '../../lib/home-text'
import type { AnalyticsUrlSearch } from '../../lib/analytics-model'
import { countyRecordsSearch, startSearches } from '../../lib/home-links'
import { Bone, HomeBand, TextPending, type NationalState } from './home-chrome'
import { Glossary } from '../profile/glossary'
import { SuppliersNote } from '../profile/suppliers-note'
import { OUT_LINK_CLASS, QUIET_NOTE_CLASS } from '../supplier/supplier-parts'
import { takesFilter } from '../../lib/analytics-model'

/** A lede the national read writes, until it lands: two lines, three on a phone. */
const NATIONAL_LEDE_PENDING = <TextPending lines={2} narrow={3} />

// ───────────────────────────────────────────────────────── the counties ──

/** Residents on 1 January of the population year, by county, from the companies hub's INS read (POP105A). */
const POPULATION = new Map(COMPANY_HUB_SNAPSHOT.counties.map((county) => [county.code, county.population]))
const NATIONAL_POPULATION = COMPANY_HUB_SNAPSHOT.national.population
const POPULATION_YEAR = COMPANY_HUB_SNAPSHOT.fiscalYear

/**
 * A layer over the counties' residents. The national figure is the country's
 * own ratio — all of the year's records over the national population — never
 * a mean of the county rates, and never only the counties SEAP could place.
 */
function countyLayer(read: NationalRead, indicator: ProcurementHomeMap): StatisticsHubCountyLayer {
  const direct = indicator === 'lei'
  const counties = direct ? read.counties.direct : read.counties.contract
  const per = direct ? 1 : 100_000
  const { values } = perResidents(counties, POPULATION, (county) => (direct ? county.value : county.count), per)
  const total = direct ? read.direct.value : read.contract.count
  const present = new Set(values.map((county) => county.code))
  return {
    code: direct ? 'seap-direct-per-resident' : 'seap-contracts-per-100k',
    period: String(read.year),
    unit: 'other',
    unitLabel: direct ? 'lei' : null,
    values: values.map((county) => ({ code: county.code, name: countyNameRo(county.code) ?? county.code, value: county.value })),
    missingCounties: ROMANIA_COUNTIES.filter((county) => !present.has(county.code)).map((county) => county.code),
    national: total !== null && NATIONAL_POPULATION > 0 ? (total / NATIONAL_POPULATION) * per : null,
  }
}

export function HomeCountiesBand({
  read,
  year,
  national,
  indicator,
  onIndicator,
}: {
  readonly read: NationalRead | undefined
  readonly year: number
  readonly national: NationalState
  readonly indicator: ProcurementHomeMap
  readonly onIndicator: (indicator: ProcurementHomeMap) => void
}) {
  const layer = useMemo(() => (read ? countyLayer(read, indicator) : null), [read, indicator])
  const { i18n } = useLingui()
  const language = useLinkLanguage()
  // Resolved here, through `i18n`, so a locale switch re-renders the band.
  const definition = useMemo<HubCountyBandDefinition>(
    () =>
      indicator === 'lei'
        ? {
            legend: i18n._(msg`Achiziții directe pe locuitor, ${year}, după județul instituției`),
            unit: i18n._(msg`lei`),
            // A county's card is read, and photographed, without the legend: it says the whole unit.
            countUnit: () => i18n._(msg`lei pe locuitor`),
            digits: 0,
            caveat: i18n._(
              msg`Calculat de Transparenta.eu: valoarea achizițiilor directe ale instituțiilor din județ, fără TVA, împărțită la populația INS din 1 ianuarie ${POPULATION_YEAR}; media țării, pe aceeași bază. Instituțiile centrale au sediul în București.`,
            ),
            source: i18n._(msg`Sursa: SEAP.`),
          }
        : {
            legend: i18n._(msg`Contracte atribuite la 100.000 de locuitori, ${year}, după județul instituției`),
            unit: i18n._(msg`la 100.000 de locuitori`),
            digits: 0,
            caveat: i18n._(
              msg`Calculat de Transparenta.eu: contractele atribuite de instituțiile din județ, la 100.000 de locuitori (populația INS din 1 ianuarie ${POPULATION_YEAR}); media țării, pe aceeași bază. Instituțiile centrale au sediul în București.`,
            ),
            source: i18n._(msg`Sursa: SEAP.`),
          },
    [indicator, year, i18n],
  )
  // A county opens exactly the population it counts: its direct purchases, or its contract awards (frameworks apart) — none
  // while the contract tabs cannot take a county (PROC-003): a link without it would answer a wider question.
  const countyLink =
    indicator === 'contracte' && !takesFilter('contracte', 'loc') ? null : (code: string): LinkOptions => ({ to: '/procurement/analytics', search: { ...countyRecordsSearch(indicator, code, year), ...language } })
  // A rate needs its denominator from the same year (DESIGN.md log, 2026-09-25): until the population read catches up, no map.
  const sameYear = POPULATION_YEAR === year
  return (
    <HomeBand id="judete" labelledBy="procurement-home-counties-title">
      <HubSectionHead
        titleId="procurement-home-counties-title"
        title={<Trans>Cât cumpără județul tău</Trans>}
        lede={
          sameYear && indicator === 'lei'
            ? layer
              ? countyLede(layer.values, layer.national, (code) => countyNameRo(code) ?? code)
              : national.isError
                ? null
                : NATIONAL_LEDE_PENDING
            : null
        }
        aside={
          <IndicatorToggle
            label={t`Indicatorul de pe hartă`}
            options={[
              { key: 'lei', label: t`Lei pe locuitor` },
              { key: 'contracte', label: t`Contracte` },
            ]}
            value={indicator}
            onChange={onIndicator}
          />
        }
      />
      {sameYear ? (
        layer ? (
          <HubCountyBand key={layer.code} layer={layer} definition={definition} countyLink={countyLink} />
        ) : national.isError ? (
          <div className="mt-10">
            <HubLoadError onRetry={national.retry} />
          </div>
        ) : (
          <CountyBandPending caveat={definition.caveat} source={definition.source} />
        )
      ) : (
        <p className="mt-8 max-w-[56ch] border-y py-4 text-sm text-muted-foreground">
          <Trans>
            Populația județelor pentru {year} nu e încă în datele paginii, iar o rată pe locuitor cere populația aceluiași an. Harta revine odată
            cu ea.
          </Trans>
        </p>
      )}
    </HomeBand>
  )
}

/**
 * The county band before its read, in `HubCountyBand`'s geometry: the map's
 * frame, the legend's height, the caveat itself (it says nothing the read
 * decides), and the ranking's two ends with the control between them.
 */
function CountyBandPending({ caveat, source }: { readonly caveat: ReactNode; readonly source: ReactNode }) {
  const ranks = (from: number) => (
    <ol className="divide-y divide-border/70">
      {Array.from({ length: 5 }, (_, index) => (
        <li key={index} className="flex min-h-11 items-center gap-3 px-1 text-sm">
          <MonoLabel className="tabular-nums text-muted-foreground/60">{String(from + index).padStart(2, '0')}</MonoLabel>
          <Bone className={index % 2 === 0 ? 'w-24' : 'w-20'} />
          <span className="h-2 flex-1 animate-pulse bg-muted/70" />
          <Bone className="w-12" />
        </li>
      ))}
    </ol>
  )
  return (
    <div className="mt-10 grid grid-cols-1 gap-10 lg:grid-cols-12 lg:gap-8">
      <div className="min-w-0 lg:col-span-7">
        <div className="aspect-[640/454] w-full animate-pulse rounded-sm bg-muted/60" aria-hidden="true" />
        <div className="mt-6 space-y-6">
          <div className="h-28 animate-pulse rounded-sm bg-muted/60 sm:h-[4.5rem]" aria-hidden="true" />
          <p className="text-xs leading-relaxed text-muted-foreground">
            {caveat} {source}
          </p>
        </div>
      </div>
      <div className="min-w-0 lg:col-span-5 lg:col-start-8" aria-hidden="true">
        <div className="border-b border-border/70 pb-2">
          <span className="block pl-1 text-xs leading-none text-muted-foreground">
            <Trans>Județ</Trans>
          </span>
        </div>
        {ranks(1)}
        <div className="min-h-11 border-y border-border/70" />
        {ranks(38)}
      </div>
    </div>
  )
}

// ─────────────────────────────────────────────── how to read, and on ──

/** The page's end: its words, each said once, and the three ways into the analysis; each opens exactly the answer it names. */
export function HomeReadingBand({ read, year }: { readonly read: NationalRead | undefined; readonly year: number }) {
  const language = useLinkLanguage()
  const searches = startSearches(year)
  const ways: readonly { readonly key: string; readonly search: AnalyticsUrlSearch; readonly label: ReactNode }[] = [
    { key: 'awards', search: searches.awards, label: read?.contract.count != null ? t`${contractsCount(read.contract.count)} din ${year}` : t`Contractele din ${year}` },
    { key: 'frameworks', search: searches.frameworks, label: read?.frameworks != null ? t`${frameworksCount(read.frameworks)} din ${year}` : t`Acordurile-cadru din ${year}` },
    { key: 'rankings', search: searches.rankings, label: t`Clasamente și filtre` },
  ]
  return (
    <HomeBand id="despre" labelledBy="procurement-home-reading-title">
      <HubSectionHead titleId="procurement-home-reading-title" title={<Trans>Cum citești cifrele</Trans>} />
      <div className="mt-8" data-reveal>
        <Glossary>
          <div className={`mt-8 max-w-[80ch] ${QUIET_NOTE_CLASS}`}>
            <SuppliersNote />
          </div>
          <nav aria-label={t`Mai departe`} className="mt-10 flex flex-wrap gap-x-8 gap-y-1 border-t pt-4">
            {ways.map((way) => (
              <Link key={way.key} to="/procurement/analytics" search={{ ...way.search, ...language }} className={OUT_LINK_CLASS}>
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
