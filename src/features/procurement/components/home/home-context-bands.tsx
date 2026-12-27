import { useMemo } from 'react'
import type { ReactNode } from 'react'
import { Link, type LinkOptions } from '@tanstack/react-router'
import { msg, t } from '@lingui/core/macro'
import { Trans, useLingui } from '@lingui/react/macro'
import { IndicatorToggle } from '@/components/landing-skin/indicator-toggle'
import { MonoLabel } from '@/components/landing-skin/mono-label'
import { RuledFrame } from '@/components/landing-skin/ruled-frame'
import { COMPANY_HUB_SNAPSHOT } from '@/features/private-companies/lib/hub-snapshot'
import { HubLoadError, HubSectionHead } from '@/features/statistics/components/hub/hub-chrome'
import { HubCountyBand, type HubCountyBandDefinition } from '@/features/statistics/components/hub/hub-county-band'
import { ROMANIA_COUNTIES, countyNameRo } from '@/lib/territory-counties'
import type { ProcurementHomeMap, ProcurementHomeRecent } from '@/schemas/procurement-home'
import type { StatisticsHubCountyLayer } from '@/schemas/statistics'
import { categoryOfCode } from '../../lib/home-categories'
import { monthText } from '../../lib/home-format'
import { perResidents, type NationalRead, type RecentRecord } from '../../lib/home-model'
import { countyLede } from '../../lib/home-text'
import type { AnalyticsUrlSearch } from '../../lib/analytics-model'
import { countyRecordsSearch, startSearches } from '../../lib/home-links'
import { HOME_RECENT_RECORDS } from '../../hooks/use-procurement-home'
import type { HomeAwards } from '../../lib/home-awards'
import { Bone, HomeBand, ProvisionalMark, TextPending, type NationalState } from './home-chrome'
import { AwardRows, PendingRows, RecordRows } from './home-rows'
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
  // Resolved here, through `i18n`, so a locale switch re-renders the band.
  const definition = useMemo<HubCountyBandDefinition>(
    () =>
      indicator === 'lei'
        ? {
            legend: i18n._(msg`Achiziții directe pe locuitor, ${year}, după județul instituției`),
            unit: i18n._(msg`lei`),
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
    indicator === 'contracte' && !takesFilter('contracte', 'loc') ? null : (code: string): LinkOptions => ({ to: '/procurement/analytics', search: countyRecordsSearch(indicator, code, year) })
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

// ──────────────────────────────────────────────────────── the newest ──

export function HomeRecentBand({
  month,
  national,
  recent,
  kind,
  onKind,
}: {
  /** The shown population's own newest month with enough data; null when the source has none yet, undefined until the national read says. */
  readonly month: string | null | undefined
  readonly national: NationalState
  /** The shown population's records: the direct purchases', or the contract awards'. */
  readonly recent:
    | { readonly kind: 'directe'; readonly data: readonly RecentRecord[] | undefined; readonly isError: boolean; readonly retry: () => void }
    | { readonly kind: 'contracte'; readonly data: HomeAwards | undefined; readonly isError: boolean; readonly retry: () => void }
  readonly kind: ProcurementHomeRecent
  readonly onKind: (kind: ProcurementHomeRecent) => void
}) {
  const { i18n } = useLingui()
  const categoryOf = (record: RecentRecord) => (record.cpvCode ? i18n._(categoryOfCode(record.cpvCode).label) : null)
  const count = recent.kind === 'contracte' ? recent.data?.rows.length : recent.data?.length
  return (
    <HomeBand id="recente" labelledBy="procurement-home-recent-title">
      <HubSectionHead
        titleId="procurement-home-recent-title"
        title={month && !(recent.kind === 'contracte' && recent.data?.newestFirst) ? <Trans>Cele mai mari din {monthText(month)}</Trans> : <Trans>Cele mai noi</Trans>}
        lede={
          month ? (
            kind === 'contracte' ? (
              <>
                {/* Ordered by date when the API refuses the value order: the lede says what the list holds then. */}
                {recent.kind === 'contracte' && recent.data?.newestFirst ? (
                  <Trans>Contractele atribuite în {monthText(month)}, cea mai nouă lună cu destule date în SEAP, cele mai noi întâi.</Trans>
                ) : (
                  <Trans>Contractele atribuite cu cea mai mare valoare publicată în {monthText(month)}, cea mai nouă lună cu destule date în SEAP.</Trans>
                )}{' '}
                <ProvisionalMark plain />
              </>
            ) : (
              <Trans>Achizițiile directe cu cea mai mare valoare finalizate în {monthText(month)}, cea mai nouă lună cu destule date în SEAP, fără TVA.</Trans>
            )
          ) : month === undefined && !national.isError ? (
            NATIONAL_LEDE_PENDING
          ) : null
        }
        aside={
          <IndicatorToggle
            label={t`Tipul`}
            options={[
              { key: 'contracte', label: t`Contracte` },
              { key: 'directe', label: t`Achiziții directe` },
            ]}
            value={kind}
            onChange={onKind}
          />
        }
      />
      <div className="mt-8" data-reveal>
        {month === undefined ? (
          national.isError ? (
            <HubLoadError onRetry={national.retry} />
          ) : (
            <PendingRows plain shape="record" rows={HOME_RECENT_RECORDS} />
          )
        ) : month === null ? (
          <p className="border-y py-4 text-sm text-muted-foreground">
            <Trans>SEAP nu are încă o lună cu destule date pentru acestea.</Trans>
          </p>
        ) : recent.isError && !recent.data ? (
          <HubLoadError onRetry={recent.retry} />
        ) : count === undefined ? (
          <PendingRows plain shape="record" rows={HOME_RECENT_RECORDS} />
        ) : recent.kind === 'contracte' && recent.data?.unavailable ? (
          <p className="border-y py-4 text-sm text-muted-foreground">
            <Trans>Lista contractelor atribuite nu e disponibilă acum.</Trans>
          </p>
        ) : count === 0 ? (
          <p className="border-y py-4 text-sm text-muted-foreground">
            <Trans>SEAP nu are încă înregistrări cu valoare pentru această lună.</Trans>
          </p>
        ) : recent.kind === 'contracte' ? (
          <AwardRows plain awards={recent.data?.rows ?? []} />
        ) : (
          <RecordRows plain records={recent.data ?? []} lead="title" fallbackTitle={categoryOf} />
        )}
        {recent.kind === 'contracte' && recent.data?.newestFirst ? (
          <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
            <Trans>Valoarea nu poate ordona lista acum: contractele lunii, cele mai noi întâi.</Trans>
          </p>
        ) : null}
      </div>
    </HomeBand>
  )
}

// ─────────────────────────────────────────────────────── ways in ──

/** Three ways into the analytics page; each card opens exactly the answer it names. */
export function HomeStartBand({ year }: { readonly year: number }) {
  const searches = startSearches(year)
  return (
    <section aria-labelledby="procurement-home-start-title">
      <RuledFrame className="py-14 sm:py-20">
        <HubSectionHead titleId="procurement-home-start-title" title={<Trans>De aici poți începe</Trans>} />
        <div className="mt-8" data-reveal>
          <ul className="grid gap-px border bg-border/70 sm:grid-cols-3">
            <StartCard
              search={searches.awards}
              title={<Trans>Contractele atribuite în {year}</Trans>}
              body={<Trans>Fiecare contract, cu instituția, firmele câștigătoare și valoarea publicată.</Trans>}
            />
            <StartCard
              search={searches.frameworks}
              title={<Trans>Acordurile-cadru din {year}</Trans>}
              body={<Trans>Plafoanele în care instituțiile cumpără apoi, fără o nouă licitație: un maxim posibil, nu o cheltuială.</Trans>}
            />
            <StartCard
              search={searches.rankings}
              title={<Trans>Clasamente</Trans>}
              body={<Trans>Instituțiile, firmele și categoriile, după număr și valoare, pe ani.</Trans>}
            />
          </ul>
        </div>
      </RuledFrame>
    </section>
  )
}

function StartCard({ search, title, body }: { readonly search: AnalyticsUrlSearch; readonly title: ReactNode; readonly body: ReactNode }) {
  return (
    <li>
      <Link to="/procurement/analytics" search={search} className="block h-full bg-background p-5 transition-colors hover:bg-muted/40">
        <span className="block text-base font-semibold tracking-tight text-foreground">{title}</span>
        <span className="mt-1.5 block text-sm leading-relaxed text-muted-foreground">{body}</span>
      </Link>
    </li>
  )
}

