import { useState } from 'react'
import { Link, type LinkOptions } from '@tanstack/react-router'
import { t } from '@lingui/core/macro'
import { Trans, useLingui } from '@lingui/react/macro'
import { ArrowUpRight } from 'lucide-react'
import { SignInToSeeMore } from '@/components/auth/sign-in-to-see-more'
import { usePagingGate } from '@/components/auth/use-paging-gate'
import { IndicatorToggle } from '@/components/landing-skin/indicator-toggle'
import { ApiAuthRequiredError } from '@/lib/api/auth-required'
import { CountyRows, ProcedureRows } from '../profile/profile-rows'
import { AwardRecordList, RecordList } from './supplier-rows'
import { useProcurementSupplierAwardTotals } from '../../hooks/use-procurement-supplier'
import { allCategoriesText } from '../../lib/buyer-text'
import type { CaServedText } from '../../lib/contract-award-model'
import { caTotalText } from '../../lib/contract-award-text'
import { categoryOfCode, type CategoryFigure } from '../../lib/home-categories'
import { contractsCount, countText, directPurchasesCount, moneyText, monthText, percentText } from '../../lib/home-format'
import { DIRECT_COMPARABLE_FROM, type RecentRecord } from '../../lib/home-model'
import { OldPortalNote } from '../profile/old-portal-note'
import { periodLinkSearch } from '../../lib/profile-period'
import { cutoffRuleText, periodText } from '../../lib/profile-period-text'
import type { ProcedureMix, SupplierView } from '../../lib/supplier-model'
import { contractsClippedText, contractsStateText, firstSaleText, noRowsText, partnersLede, whereLede } from '../../lib/supplier-text'
import { HubLoadError, HubPending } from '@/features/statistics/components/hub/hub-chrome'
import { HubCountyBand, type HubCountyBandDefinition } from '@/features/statistics/components/hub/hub-county-band'
import { ROMANIA_COUNTIES, countyNameRo } from '@/lib/territory-counties'
import { useLinkLanguage } from '@/lib/hooks/use-link-language'
import { cn, getUserLocale } from '@/lib/utils'
import type { ProcurementSupplierGrain } from '@/schemas/procurement-supplier'
import type { StatisticsHubCountyLayer } from '@/schemas/statistics'
import { linkCodeOf, analyticsLinkOf, exactPrefixOf } from '../../lib/supplier-links'
import { AnalyticsLink, Band, CAPTION_CLASS, CONTRACT_FILL, DIRECT_FILL, EMPTY_CLASS, FillRows, OUT_LINK_CLASS, QUIET_LINK_CLASS, QUIET_NOTE_CLASS, ShareStrip, Stat, type StripSegment } from './supplier-parts'
import { ShowMoreButton } from '../profile/show-more'

/**
 * The bands after the clients: how the firm gets its sales (the two routes
 * side by side, the awards by procedure, the direct purchases by size), what
 * it sells, where its buyers are, with whom it wins, the largest records, and
 * the firm last. Each keeps its caveats behind the one marker in its title,
 * and its rows open the analysis on their own question (`lib/supplier-links.ts`).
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

/** A row's name as a link: the row's own words, underlined on a pointer. */
const ROW_NAME_LINK = 'rounded-[1px] underline decoration-border underline-offset-4 transition-colors hover:decoration-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring'

/**
 * The awards by procedure, by number: the analysis's own count of the period, said with its own total. Shown only beside
 * awards that were read: a code whose awards are not listed, or not read, gets the awards' state, never a count.
 */
function ProcedureMixRows({ view, procedures }: { readonly view: SupplierView; readonly procedures: ReadState<ProcedureMix> }) {
  const period = periodText(view.period)
  const mix = procedures.data
  const unread = contractsStateText(view)
  // No procedure counted in a period whose awards are only partly published (cut by the floor): said as that, never as none.
  const clipped = contractsClippedText(view)
  return (
    <div>
      <h3 className={CAPTION_CLASS}>{unread === null && mix && mix.served && mix.total > 0 ? <Trans>Contracte, după procedură: {contractsCount(mix.total)} numărate</Trans> : <Trans>Contracte, după procedură</Trans>}</h3>
      <div className="mt-3">
        {view.awardsState === 'pending' ? (
          <HubPending rows={4} />
        ) : unread !== null ? (
          <p className={EMPTY_CLASS}>{unread}</p>
        ) : procedures.isError && !mix ? (
          <HubLoadError onRetry={procedures.retry} />
        ) : !mix ? (
          <HubPending rows={4} />
        ) : !mix.served ? (
          // An abstained answer's empty buckets are no answer: unknown, never „none".
          <p className={EMPTY_CLASS}>
            <Trans>Procedura contractelor nu este disponibilă acum pentru {period}.</Trans>
          </p>
        ) : mix.total === 0 && clipped !== null ? (
          <p className={EMPTY_CLASS}>{clipped}</p>
        ) : (
          <>
            <ProcedureRows procedures={mix.rows} unlisted={mix.unlisted} empty={t`Niciun contract numărat pe proceduri în ${period}.`} />
            {mix.total > 0 && clipped !== null ? <p className={cn('mt-2', QUIET_NOTE_CLASS)}>{clipped}</p> : null}
          </>
        )}
      </div>
    </div>
  )
}

export function SupplierHowBand({ view, procedures }: { readonly view: SupplierView; readonly procedures: ReadState<ProcedureMix> }) {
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
              Procedurile sunt numărate de analiza SEAP, pe contractele de sine stătătoare din perioadă; acordurile-cadru sunt numărate separat, așa că numărul lor poate fi sub cel al
              contractelor din lista firmei.
            </Trans>
          </p>
        </>
      }
    >
      <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:gap-8">
        <div className="grid grid-cols-1 gap-8 sm:grid-cols-2 lg:col-span-5 lg:grid-cols-1">
        <Stat
          ink={DIRECT_FILL}
          value={view.direct.count === null ? '—' : countText(view.direct.count)}
          label={<Trans>achiziții directe, {period}</Trans>}
          notes={[
            hasDirect && view.direct.value !== null ? t`${moneyText(view.direct.value)}, fără TVA` : null,
            t`fără licitație`,
            // The mean over the purchases with a published value: how large a routine sale is.
            hasDirect && view.direct.value !== null && (view.direct.valued ?? 0) > 0 ? t`în medie ${moneyText(view.direct.value / (view.direct.valued ?? 1))} pe achiziție` : null,
            hasDirect ? (
              <AnalyticsLink key="link" search={analyticsLinkOf({ tip: 'directe', furnizor: linkCodeOf(view), period: view.period, dupa: 'inregistrari' })} hint={t`achizițiile directe de la firmă din perioadă, în analiză`} kind="how-direct" className={cn('mt-1', QUIET_LINK_CLASS)}>
                <Trans>Vezi achizițiile directe</Trans>
                <ArrowUpRight className="size-3" aria-hidden="true" />
              </AnalyticsLink>
            ) : null,
            hasDirect ? <OldPortalNote key="old-portal" from={view.period.from} to={view.period.through ?? String(view.period.year)} /> : null,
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
              <AnalyticsLink key="link" search={analyticsLinkOf({ tip: 'contracte', furnizor: linkCodeOf(view), period: view.period, dupa: 'inregistrari' })} hint={t`contractele câștigate de firmă în perioadă, în analiză; acordurile-cadru sunt numărate separat acolo`} kind="how-contracts" className={cn('mt-1', QUIET_LINK_CLASS)}>
                <Trans>Vezi contractele</Trans>
                <ArrowUpRight className="size-3" aria-hidden="true" />
              </AnalyticsLink>
            ) : null,
          ]}
        />
      </div>
        <div className="min-w-0 lg:col-span-6 lg:col-start-7">
          <ProcedureMixRows view={view} procedures={procedures} />
        </div>
      </div>
    </Band>
  )
}

// ───────────────────────────────────────────────────── what it sells ──

const STRIP_CATEGORIES = 5

export function SupplierWhatBand({ view, choice, onChoice }: { readonly view: SupplierView; readonly choice: ProcurementSupplierGrain; readonly onChoice: (choice: ProcurementSupplierGrain) => void }) {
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
              search: analyticsLinkOf({ tip, furnizor: linkCodeOf(view), period: view.period, dupa: 'categorie' }),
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
              const own = prefix ? analyticsLinkOf({ tip, furnizor: linkCodeOf(view), cpv: prefix, period: view.period, dupa: 'inregistrari' }) : null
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
            <ShowMoreButton expanded={all} onToggle={() => setAll((value) => !value)} more={allCategoriesText(rows.length)} />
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

export function SupplierWhereBand({ view }: { readonly view: SupplierView }) {
  const direct = view.countiesOf === 'direct'
  const period = periodText(view.period)
  // A county's records in the analysis; no link where the population refuses the buyer's county (contracts: PROC-003).
  const countySearch = (code: string) => analyticsLinkOf({ tip: direct ? 'directe' : 'contracte', furnizor: linkCodeOf(view), judet: code, period: view.period, dupa: 'inregistrari' })
  const linked = view.counties.some((row) => countySearch(row.code) !== null)
  const searchOf = linked ? (code: string) => countySearch(code) ?? {} : undefined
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
  const countyLink = (code: string): LinkOptions => ({ to: '/procurement/analytics', search: countySearch(code) ?? {} })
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
            empty={noRowsText(view, 'counties')}
          />
        </div>
      )}
    </Band>
  )
}

// ───────────────────────────────────────────────────────── with whom ──

export function SupplierPartnersBand({ view }: { readonly view: SupplierView }) {
  const language = useLinkLanguage()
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
                  <Link to="/procurement/suppliers/$cui" params={{ cui: partner.link.code }} search={{ ...periodLinkSearch(view.period), ...language }} className={ROW_NAME_LINK}>
                    {partner.label}
                  </Link>
                ) : partner.link?.to === 'winner' ? (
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

export function SupplierLargestBand({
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
  const language = useLinkLanguage()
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
          <RecordList records={direct.data} cui={view.cui} fallbackTitle={fallbackTitle} language={language} className={COLUMNS} />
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
          <AnalyticsLink search={analyticsLinkOf({ tip: 'directe', furnizor: linkCodeOf(view), period: view.period, dupa: 'inregistrari' })} hint={t`toate achizițiile directe de la firmă din perioadă, în analiză`} kind="largest-direct" className={OUT_LINK_CLASS}>
            <Trans>Toate achizițiile directe din {period}</Trans>
            <ArrowUpRight className="size-3.5" aria-hidden="true" />
          </AnalyticsLink>
        </div>
      ) : null}
    </Band>
  )
}

/** The API's refusal of the awards' later page, as the paging gate reads it (the read keeps the first page and says only that). */
const PAGE_REFUSED = new ApiAuthRequiredError()

function LargestAwards({ view, fallbackTitle }: { readonly view: SupplierView; readonly fallbackTitle: (record: { readonly cpvCode: string | null }) => string | null }) {
  const unread = contractsStateText(view)
  const awards = view.awards
  const period = periodText(view.period)
  // The awards past the first page are a signed-in reader's (owner, 1 December 2026). Held back or refused, the bands say
  // they count the largest read, and the way to sign in follows the list.
  const held = awards?.pastFirstPage
  const gate = usePagingGate({ hasMore: held !== undefined, error: held === 'refused' ? PAGE_REFUSED : undefined })
  if (view.awardsState === 'pending') return <HubPending rows={6} />
  if (unread !== null || !awards) return <p className={EMPTY_CLASS}>{unread}</p>
  const clipped = contractsClippedText(view)
  return (
    <>
      <SupplierAwardTotals cui={view.cui} window={awards.window} listed={view.contracts.largest.length > 0 ? 'rows' : view.contracts.count > 0 ? 'link' : 'none'} />
      {view.contracts.largest.length > 0 ? (
        <AwardRecordList records={view.contracts.largest} fallbackTitle={fallbackTitle} className={COLUMNS} />
      ) : (
        <p className={EMPTY_CLASS}>
          {view.contracts.count > 0 ? <Trans>Niciun contract cu valoare publicată în {period}.</Trans> : awards.clipped ? <Trans>Niciun contract atribuit publicat în {period}.</Trans> : <Trans>Niciun contract în {period}.</Trans>}
        </p>
      )}
      {gate === 'sign-in' || gate === 'renew' ? <SignInToSeeMore state={gate} className="mt-3" /> : null}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
        <p className={cn('max-w-[70ch]', QUIET_NOTE_CLASS)}>
          {[clipped, view.contracts.undated > 0 ? t`${countText(view.contracts.undated)} dintre contractele firmei nu au dată de atribuire și nu apar în nicio perioadă.` : null].filter(Boolean).join(' ')}
        </p>
        {view.contracts.count > 0 ? (
          <AnalyticsLink search={analyticsLinkOf({ tip: 'contracte', furnizor: linkCodeOf(view), period: view.period, dupa: 'inregistrari' })} hint={t`toate contractele câștigate de firmă în perioadă, în analiză`} kind="largest-contracts" className={OUT_LINK_CLASS}>
            <Trans>Toate contractele din {period}</Trans>
            <ArrowUpRight className="size-3.5" aria-hidden="true" />
          </AnalyticsLink>
        ) : null}
      </div>
    </>
  )
}

/**
 * The firm's contract-award money in the awards' window (owner, 28 November
 * 2026: totals as on the buyer's page): awarded, price changes and framework
 * ceilings, each with the API's own label, side by side and never added up.
 * Withheld for a firm the money build gives no id: said as the totals only —
 * its awards are listed below. A failure leaves the counts and the list.
 */
function SupplierAwardTotals({ cui, window, listed }: { readonly cui: string; readonly window: { readonly from: string; readonly to: string | null }; readonly listed: 'rows' | 'link' | 'none' }) {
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
      <p className="mb-6 border-y py-4 text-sm text-muted-foreground" data-testid="supplier-award-totals-withheld">
        {listed === 'rows' ? (
          <Trans>Totalurile în lei nu sunt publicate deocamdată pentru acest furnizor. Contractele lui sunt listate mai jos.</Trans>
        ) : listed === 'link' ? (
          // No award with a value to list here: the way to them is the full list's link.
          <Trans>Totalurile în lei nu sunt publicate deocamdată pentru acest furnizor. Contractele lui sunt în lista completă, la legătura de mai jos.</Trans>
        ) : (
          <Trans>Totalurile în lei nu sunt publicate deocamdată pentru acest furnizor.</Trans>
        )}
      </p>
    )
  }
  // No record of any kind in the window: the money has nothing to say beside the list.
  if (query.data.figures.every((figure) => figure.recordCount === 0 && figure.sumLei === 0)) return null
  return (
    <div className="mb-6">
      <dl className="grid grid-cols-1 gap-4 border-y py-4 sm:grid-cols-3">
        {query.data.figures.map((figure) => (
          <div key={figure.valueKind}>
            <dt className="text-xs text-muted-foreground">{served(figure.label)}</dt>
            <dd className="mt-1 text-lg font-semibold tabular-nums text-foreground">{caTotalText(figure.sumLei, figure.valueKind === 'modification_change')}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-2 max-w-[70ch] text-xs leading-relaxed text-muted-foreground">
        <Trans>Cele trei valori nu se adună între ele: plafonul unui acord-cadru este o valoare maximă, nu o sumă atribuită.</Trans> {served(query.data.explanation)}
      </p>
    </div>
  )
}

// ──────────────────────────────────────────────────────────── the firm ──

/** The firm's size and its history in SEAP, late, and the source, said once for the page. */
export function SupplierFirmBand({ view }: { readonly view: SupplierView }) {
  const language = useLinkLanguage()
  const cutoff = view.cutoff.direct
  const { company } = view
  const latest = company?.latest ?? null
  const facts = [
    view.firstYear !== null ? { term: t`Prima vânzare în SEAP`, value: firstSaleText(view.firstYear, view.contractYearsCovered) } : null,
    latest?.turnover != null ? { term: t`Cifra de afaceri, ${latest.fiscalYear}`, value: moneyText(latest.turnover) } : null,
    latest?.employees != null ? { term: t`Angajați, ${latest.fiscalYear}`, value: countText(latest.employees) } : null,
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
        company ? (
          <Link to="/companies/$cui" params={{ cui: view.cui }} search={language} className={OUT_LINK_CLASS}>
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
        {cutoff ? (
          <>
            <Trans>Datele SEAP merg până în {monthText(cutoff)}.</Trans> {cutoffRuleText()}
          </>
        ) : null}
      </p>
    </Band>
  )
}
