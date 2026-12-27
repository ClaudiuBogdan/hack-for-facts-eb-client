import type { ReactNode } from 'react'
import { Link } from '@tanstack/react-router'
import { t } from '@lingui/core/macro'
import { Trans, useLingui } from '@lingui/react/macro'
import { ArrowDown } from 'lucide-react'
import { IndicatorToggle } from '@/components/landing-skin/indicator-toggle'
import { HUB_CAPTION_CLASS, HubLoadError, HubSectionHead } from '@/features/statistics/components/hub/hub-chrome'
import { HubInfoNote } from '@/features/statistics/components/hub/hub-info-note'
import { cn } from '@/lib/utils'
import type { ProcurementHomeBuyers, ProcurementHomeMoney, ProcurementHomeSellers } from '@/schemas/procurement-home'
import type { Concentration } from '../../api/procurement-analytics-api'
import type { HomeCategoriesRead } from '../../api/procurement-home-api'
import type { AnalyticsUrlSearch } from '../../lib/analytics-model'
import { awardsSearch, buyersSearch, categoriesSearch, directMonthsSearch, sellersSearch, valueBandSearch } from '../../lib/home-chart-links'
import { bigCountText, countText, firmsCount, lowerFirst, moneyFigure, moneyText, monthText, percentText, unitCount } from '../../lib/home-format'
import { caPartyLabel } from '../../lib/contract-award-model'
import { HOME_LARGEST_AWARDS, type HomeAwards } from '../../lib/home-awards'
import type { NationalRead, Ranking } from '../../lib/home-model'
import { PROCEDURE_OPEN, PROCEDURE_UNPUBLISHED, monthGrid, peakMonth, procedureShare, type SellersRead, type TrendsRead, type ValueBand } from '../../lib/home-trends'
import { whatLede } from '../../lib/home-text'
import { cutoffRuleText } from '../../lib/profile-period-text'
import { daSuppliersUnavailableText } from '../../lib/withheld-party'
import { Bone, HomeBand, ProvisionalMark, SHOW_MORE_CLASS } from './home-chrome'
import { BandBars, ContractSpikes, LegendMark, MonthHeat, ProcedureYears, ShareBar, Treemap, type ShareSegment } from './home-charts'
import { AwardRows, PartyRows, PendingRows } from './home-rows'

/**
 * The front door's bands that lead with a chart: what the money buys, the
 * year's largest contracts, who buys, who wins, how it is bought and when.
 * Each stands on its own read, holds its shape while the read is pending and
 * says so with a retry when it fails.
 *
 * Every figure printed is one the API served for a bucket, a record or a
 * scope. A bar's or a tile's size is drawn from those figures; no share is
 * added to another and no count is divided by a total here.
 */

export interface ReadState<T> {
  readonly data: T | undefined
  readonly isError: boolean
  readonly retry: () => void
}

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

type Grain = 'contracte' | 'directe'

function GrainToggle({ value, onChange }: { readonly value: Grain; readonly onChange: (value: Grain) => void }) {
  return (
    <div className="sm:w-fit">
      <IndicatorToggle
        label={t`Banii din`}
        options={[
          { key: 'contracte', label: t`Contracte` },
          { key: 'directe', label: t`Achiziții directe` },
        ]}
        value={value}
        onChange={onChange}
      />
    </div>
  )
}

/** A band's two columns: its head, which stays in view on a wide screen while the chart scrolls, and the chart. */
function BandColumns({ head, children }: { readonly head: ReactNode; readonly children: ReactNode }) {
  return (
    <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
      <div className="lg:sticky lg:top-20 lg:col-span-4 lg:self-start">{head}</div>
      <div className="lg:col-span-7 lg:col-start-6" data-reveal>
        {children}
      </div>
    </div>
  )
}

// ──────────────────────────────────────────────────── what stands out ──

function StandoutRow({ figure, label, hash, failed }: { readonly figure: string | undefined; readonly label: ReactNode; readonly hash: string; readonly failed: boolean }) {
  // A figure whose read failed is left out; its band says so, with a retry.
  if (failed && figure === undefined) return null
  return (
    <li>
      <a
        href={`#${hash}`}
        className="group grid grid-cols-[6.5rem_minmax(0,1fr)_auto] items-baseline gap-x-3 px-1 py-2.5 transition-colors hover:bg-muted/40 sm:grid-cols-[8.25rem_minmax(0,1fr)_auto]"
      >
        <span className="text-xl font-semibold tabular-nums tracking-tight text-foreground sm:text-2xl">{figure ?? <Bone className="w-16" />}</span>
        <span className="text-sm leading-snug text-muted-foreground group-hover:text-foreground">{label}</span>
        <ArrowDown className="size-3.5 self-center text-muted-foreground" aria-hidden="true" />
      </a>
    </li>
  )
}

/**
 * The hero's panel: what stands out in the year, a figure per band, each
 * read by its band's own request and a link to that band.
 */
export function HomeStandouts({
  year,
  categories,
  largest,
  national,
  sellers,
  bands,
}: {
  readonly year: number
  readonly categories: ReadState<HomeCategoriesRead>
  readonly largest: ReadState<HomeAwards>
  /** The national read: the contract awards' buyers, where the API ranked them by awarded value. */
  readonly national: ReadState<NationalRead>
  readonly sellers: ReadState<SellersRead>
  readonly bands: ReadState<readonly ValueBand[]>
}) {
  const { i18n } = useLingui()
  const category = categories.data?.contract.find((row) => row.share !== null && row.value !== null)
  // The largest only where the list came by value: a list the API orders by date names no largest.
  const top = largest.data && !largest.data.newestFirst && !largest.data.unavailable ? largest.data.rows.find((award) => award.value !== null) : undefined
  const buyer = national.data?.buyers.contract.rankedBy === 'value' ? national.data.buyers.contract.rows[0] : undefined
  const small = bands.data?.[0]
  return (
    <section className="border bg-background p-5 shadow-sm sm:p-6" aria-labelledby="procurement-home-standouts-title">
      <h2 id="procurement-home-standouts-title" className="text-sm font-semibold text-foreground">
        <Trans>Ce iese în evidență în {year}</Trans>
      </h2>
      <ul className="mt-3 divide-y divide-border/70 border-y border-border/70">
        <StandoutRow
          hash="ce"
          figure={category?.share != null ? percentText(category.share, 0) : undefined}
          label={
            category ? (
              <Trans>din valoarea contractelor merge pe {lowerFirst(i18n._(category.category.label))}</Trans>
            ) : (
              <Trans>din valoarea contractelor, cea mai mare categorie</Trans>
            )
          }
          failed={categories.isError || (categories.data !== undefined && !category)}
        />
        <StandoutRow
          hash="mari"
          figure={top?.value != null ? moneyText(top.value) : undefined}
          label={<Trans>cel mai mare contract atribuit în {year}</Trans>}
          failed={largest.isError || (largest.data !== undefined && !top)}
        />
        <StandoutRow
          hash="cine-cumpara"
          figure={buyer?.share != null ? percentText(buyer.share, 0) : undefined}
          label={
            buyer ? (
              <Trans>din valoarea contractelor vine de la un singur cumpărător: {buyer.label}</Trans>
            ) : (
              <Trans>din valoarea contractelor vine de la un singur cumpărător</Trans>
            )
          }
          failed={national.isError || (national.data !== undefined && buyer?.share == null)}
        />
        <StandoutRow
          hash="cine-vinde"
          figure={jointByValue(sellers.data) != null ? percentText(jointByValue(sellers.data)!, 0) : undefined}
          label={<Trans>din valoarea contractelor a fost câștigată de firme în asociere</Trans>}
          failed={sellers.isError || (sellers.data !== undefined && jointByValue(sellers.data) === null)}
        />
        <StandoutRow
          hash="cum"
          figure={small?.count != null ? bigCountText(small.count) : undefined}
          label={<Trans>achiziții directe sub 1.000 de lei</Trans>}
          failed={bands.isError || (bands.data !== undefined && small?.count == null)}
        />
      </ul>
      <p className="mt-3 text-xs text-muted-foreground">
        <Trans>Valorile contractelor sunt cele atribuite, nu plăți.</Trans> <ProvisionalMark plain />
      </p>
    </section>
  )
}

// ───────────────────────────────────────────────────── what the money buys ──

export function HomeWhatBand({
  year,
  categories,
  money,
  onMoney,
}: {
  readonly year: number
  readonly categories: ReadState<HomeCategoriesRead>
  readonly money: ProcurementHomeMoney
  readonly onMoney: (money: ProcurementHomeMoney) => void
}) {
  const { i18n } = useLingui()
  const grain = money === 'contracte' ? 'contract' : 'direct'
  const rows = categories.data?.[grain] ?? []
  // The page's own sentence on the categories (served shares), with the contract money's mark.
  const sentence = categories.data ? whatLede(categories.data, year, i18n) : null
  const lede = sentence ? (
    <>
      {sentence} <ProvisionalMark plain />
    </>
  ) : undefined
  return (
    <HomeBand id="ce" labelledBy="procurement-home-what-title">
      <BandColumns
        head={
          <HubSectionHead
            titleId="procurement-home-what-title"
            title={
              <Trans>
                Pe ce se duc
                <br />
                banii publici
              </Trans>
            }
            lede={lede}
          />
        }
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <GrainToggle value={money} onChange={onMoney} />
          <HubInfoNote>
            <p>
              <Trans>
                Categoriile grupează codurile CPV ale achizițiilor. Valorile contractelor sunt cele atribuite; ale achizițiilor directe sunt fără TVA. Cele două nu se adună.
              </Trans>
            </p>
          </HubInfoNote>
        </div>
        <div className="mt-5">
          <Slot state={categories} pending={<ChartPending className="h-80" />}>
            {() => (
              <Treemap
                key={grain}
                title={money === 'contracte' ? t`Valoarea contractelor din ${year}, pe categorii` : t`Valoarea achizițiilor directe din ${year}, pe categorii`}
                items={rows.flatMap((row) =>
                  row.value !== null && row.value > 0
                    ? [
                        {
                          key: row.category.key,
                          label: i18n._(row.category.label),
                          value: row.value,
                          figure: row.share !== null ? percentText(row.share) : moneyFigure(row.value),
                          shortFigure: row.share !== null ? percentText(row.share, 0) : '',
                          detail: `${moneyText(row.value)} · ${unitCount(grain, row.count)}`,
                        },
                      ]
                    : [],
                )}
              />
            )}
          </Slot>
        </div>
        <AnalyticsLink search={categoriesSearch(money, year)}>
          <Trans>Toate categoriile, pe coduri CPV</Trans>
        </AnalyticsLink>
      </BandColumns>
    </HomeBand>
  )
}

// ───────────────────────────────────────────── the year's largest contracts ──

export function HomeLargestBand({
  year,
  largest,
}: {
  readonly year: number
  /** The year's largest contract awards: a read of their own (the server's, seeded), which stands whatever the other reads do. */ readonly largest: ReadState<HomeAwards>
}) {
  const awards = largest.data
  const rows = awards?.rows ?? []
  const byValue = awards !== undefined && !awards.newestFirst
  // The list's two ends, where each has a value to say.
  const first = rows[0]?.value ?? null
  const last = rows[rows.length - 1]?.value ?? null
  const joint = rows.some((award) => award.joint)
  return (
    <HomeBand id="mari" labelledBy="procurement-home-largest-title">
      <BandColumns
        head={
          <HubSectionHead
            titleId="procurement-home-largest-title"
            title={
              <Trans>
                Cele mai mari
                <br />
                contracte din {year}
              </Trans>
            }
            lede={
              byValue && first !== null && last !== null && rows.length > 1 ? (
                <>
                  <Trans>
                    Primele {rows.length}, de la {moneyText(last)} la {moneyText(first)}.
                  </Trans>{' '}
                  <ProvisionalMark plain />
                </>
              ) : undefined
            }
          />
        }
      >
        <div className="flex items-start justify-between gap-3">
          <p className={HUB_CAPTION_CLASS}>
            <Trans>Când au fost semnate și cât valorează</Trans>
          </p>
          <HubInfoNote>
            <p>
              <Trans>Valoarea atribuită, așa cum a fost publicată în SEAP: nu e o plată.</Trans>
            </p>
            {joint ? (
              <p>
                <Trans>Valoarea e a întregului contract; la o asociere de firme, SEAP nu publică partea fiecăreia.</Trans>
              </p>
            ) : null}
          </HubInfoNote>
        </div>
        <div className="mt-10">
          <Slot
            state={largest}
            pending={
              <>
                <ChartPending className="h-52" />
                <PendingRows plain className="mt-6" shape="record" rows={HOME_LARGEST_AWARDS} />
              </>
            }
          >
            {(data) =>
              data.unavailable ? (
                <p className="border-y py-4 text-sm text-muted-foreground">
                  <Trans>Lista contractelor atribuite nu e disponibilă acum.</Trans>
                </p>
              ) : data.rows.length === 0 ? (
                <p className="border-y py-4 text-sm text-muted-foreground">
                  <Trans>SEAP nu are încă contracte atribuite cu valoare în {year}.</Trans>
                </p>
              ) : (
                <>
                  {/* The spikes only for a list that came by value, with values to draw. */}
                  {data.newestFirst || !data.rows.some((award) => award.value !== null) ? null : (
                    <ContractSpikes
                      title={t`Cele mai mari contracte din ${year}, după ziua semnării și valoare`}
                      year={year}
                      items={data.rows.flatMap((award) =>
                        award.value === null
                          ? []
                          : [
                              {
                                id: award.id,
                                date: award.date,
                                value: award.value,
                                title: award.detailsPending ? t`Detaliile nu sunt disponibile acum` : (award.title ?? t`Fără titlu publicat`),
                                note: award.buyer ? caPartyLabel(award.buyer, 'buyer') : '',
                              },
                            ],
                      )}
                    />
                  )}
                  <AwardRows plain className="mt-6" awards={data.rows} />
                </>
              )
            }
          </Slot>
        </div>
        <Link to="/procurement/analytics" search={awardsSearch(year)} className={cn(SHOW_MORE_CLASS, 'mt-2')}>
          <Trans>Vezi toate în analiză</Trans>
        </Link>
        {awards?.newestFirst ? (
          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
            <Trans>Valoarea nu poate ordona lista acum: contractele atribuite în {year}, cele mai noi întâi.</Trans>
          </p>
        ) : null}
      </BandColumns>
    </HomeBand>
  )
}

// ──────────────────────────────────────────────────────────── who buys ──

/** The ranking's rows as the bar's segments, each at its served share; the rest of the bar is the API's `other` bucket when it served one. */
function buyerSegments(ranking: Ranking, rest: number | null, restLabel: string): readonly ShareSegment[] {
  const named = ranking.rows.flatMap((row, rank): ShareSegment[] =>
    row.share === null ? [] : [{ key: row.key, label: row.label, width: row.share, figure: percentText(row.share), fill: rank < 2 ? 'first' : rank < 5 ? 'second' : 'third' }],
  )
  // The rest of the bar: the API's `other` bucket at its served share; without one, only the width left, with no figure.
  if (rest !== null) return [...named, { key: 'rest', label: restLabel, width: rest, figure: percentText(rest), fill: 'rest' }]
  return [...named, { key: 'rest', label: restLabel, width: Math.max(1 - named.reduce((sum, segment) => sum + segment.width, 0), 0), fill: 'rest' }]
}

export function HomeBuyersBand({
  year,
  national,
  buyers,
  onBuyers,
}: {
  readonly year: number
  /** Both rankings are the national read's: the contracts' by awarded value, the direct purchases' by value. */
  readonly national: ReadState<NationalRead>
  readonly buyers: ProcurementHomeBuyers
  readonly onBuyers: (buyers: ProcurementHomeBuyers) => void
}) {
  const contract = buyers === 'contracte'
  const state: ReadState<Ranking> = { data: national.data?.buyers[contract ? 'contract' : 'direct'], isError: national.isError, retry: national.retry }
  const ranking = state.data
  const first = ranking?.rankedBy === 'value' ? ranking.rows[0] : undefined
  const rest = contract ? (national.data?.contractBuyersRest ?? null) : null
  return (
    <HomeBand id="cine-cumpara" labelledBy="procurement-home-buyers-title">
      <BandColumns
        head={
          <HubSectionHead
            titleId="procurement-home-buyers-title"
            title={
              <Trans>
                Instituțiile care
                <br />
                cumpără cel mai mult
              </Trans>
            }
            lede={
              first?.share != null ? (
                contract ? (
                  <>
                    <Trans>
                      {first.label}: {percentText(first.share)} din valoarea contractelor din {year}.
                    </Trans>{' '}
                    <ProvisionalMark plain />
                  </>
                ) : (
                  <Trans>
                    {first.label}: {percentText(first.share)} din valoarea achizițiilor directe din {year}.
                  </Trans>
                )
              ) : undefined
            }
          />
        }
      >
        <GrainToggle value={buyers} onChange={onBuyers} />
        <div className="mt-5">
          <Slot state={state} pending={<PendingRows plain shape="party" rows={10} />}>
            {(data) => (
              <>
                {/* Only where the server ranked by money: the shares are of what it ranked by. */}
                {data.rankedBy === 'value' ? (
                  <ShareBar
                    key={`bar-${buyers}`}
                    title={contract ? t`Valoarea contractelor din ${year}, pe cumpărători` : t`Valoarea achizițiilor directe din ${year}, pe cumpărători`}
                    segments={buyerSegments(data, rest, t`celelalte instituții`)}
                    legend={[
                      { key: 'top', label: t`primii 10 cumpărători`, fill: 'first' },
                      { key: 'rest', label: t`celelalte instituții`, ...(rest === null ? {} : { figure: percentText(rest) }), fill: 'rest' as const },
                    ]}
                  />
                ) : null}
                <PartyRows plain key={`rows-${buyers}`} className="mt-5" ranking={data} grain={contract ? 'contract' : 'direct'} kind="authority" year={year} />
              </>
            )}
          </Slot>
        </div>
        <AnalyticsLink search={buyersSearch(buyers, year)}>
          <Trans>Toți cumpărătorii</Trans>
        </AnalyticsLink>
      </BandColumns>
    </HomeBand>
  )
}

// ─────────────────────────────────────────────────────────── who sells ──

/** The joint group's share of the awarded value; none when the ranking fell back to counts, whose share is of contracts, not money. */
function jointByValue(data: SellersRead | undefined): number | null {
  return data?.ranking.rankedBy === 'value' ? data.joint : null
}

function sellerSegments(data: SellersRead): readonly ShareSegment[] {
  const group = (key: string, label: string, share: number | null, fill: ShareSegment['fill']): ShareSegment[] =>
    share === null ? [] : [{ key, label, width: share, figure: percentText(share), fill }]
  return [
    ...group('joint', t`firme în asociere`, data.joint, 'unattributed'),
    ...data.firms.flatMap((row) => group(row.key, row.label, row.share, 'first')),
    ...group('others', t`celelalte firme care au câștigat singure`, data.others, 'third'),
    ...group('withheld', t`furnizori nenumiți`, data.withheld, 'rest'),
  ]
}

export function HomeSellersBand({
  year,
  national,
  sellers,
  concentration,
  view,
  onView,
}: {
  readonly year: number
  readonly national: ReadState<NationalRead>
  readonly sellers: ReadState<SellersRead>
  /** The direct purchases' concentration, read while their view is open; undefined until it lands. */
  readonly concentration: Concentration | null | undefined
  readonly view: ProcurementHomeSellers
  readonly onView: (view: ProcurementHomeSellers) => void
}) {
  const joint = jointByValue(sellers.data)
  // The API's own share of the `joint` group: nothing is divided here.
  const lede =
    view === 'contracte' ? (
      joint !== null && joint > 0 ? (
        <>
          <Trans>
            {percentText(joint)} din valoarea contractelor din {year} a fost câștigată de firme în asociere.
          </Trans>{' '}
          <ProvisionalMark plain />
        </>
      ) : undefined
    ) : concentration?.top5 != null && concentration.firms !== null ? (
      <Trans>
        Primele 5 firme: {percentText(concentration.top5)} din valoarea achizițiilor directe din {year}, din {firmsCount(concentration.firms)}.
      </Trans>
    ) : undefined
  return (
    <HomeBand id="cine-vinde" labelledBy="procurement-home-sellers-title">
      <BandColumns
        head={
          <HubSectionHead
            titleId="procurement-home-sellers-title"
            title={
              <Trans>
                Firmele care
                <br />
                vând statului
              </Trans>
            }
            lede={lede}
          />
        }
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <GrainToggle value={view} onChange={onView} />
          <HubInfoNote>
            <p>
              <Trans>SEAP publică valoarea întreagă a unui contract câștigat în asociere, nu partea fiecărei firme: suma nu intră în totalul niciunei firme.</Trans>
            </p>
            <p>
              <Trans>Furnizorii nenumiți sunt cei pe care platforma nu îi poate numi.</Trans>
            </p>
          </HubInfoNote>
        </div>
        <div className="mt-5">
          {view === 'contracte' ? (
            <Slot state={sellers} pending={<PendingRows plain shape="party" rows={10} />}>
              {(data) => (
                <>
                  {data.ranking.rankedBy === 'value' ? (
                    <ShareBar
                      title={t`Valoarea contractelor din ${year}, după cine le-a câștigat`}
                      segments={sellerSegments(data)}
                      legend={[
                        ...(data.joint === null ? [] : [{ key: 'joint', label: t`în asociere`, figure: percentText(data.joint), fill: 'unattributed' as const }]),
                        { key: 'top', label: t`primele 10 firme, singure`, fill: 'first' as const },
                        ...(data.others === null ? [] : [{ key: 'others', label: t`celelalte firme, singure`, figure: percentText(data.others), fill: 'third' as const }]),
                        ...(data.withheld === null ? [] : [{ key: 'withheld', label: t`furnizori nenumiți`, figure: percentText(data.withheld), fill: 'rest' as const }]),
                      ]}
                    />
                  ) : null}
                  <PartyRows plain className="mt-5" ranking={data.ranking} grain="contract" kind="supplier" year={year} />
                </>
              )}
            </Slot>
          ) : (
            <Slot state={national} pending={<PendingRows plain shape="party" rows={10} />}>
              {(data) =>
                data.directSellers ? (
                  <PartyRows plain ranking={data.directSellers} grain="direct" kind="supplier" year={year} />
                ) : (
                  <p className="border-y py-4 text-sm text-muted-foreground">{daSuppliersUnavailableText()}</p>
                )
              }
            </Slot>
          )}
        </div>
        <AnalyticsLink search={sellersSearch(view, year)}>
          <Trans>Toate firmele</Trans>
        </AnalyticsLink>
      </BandColumns>
    </HomeBand>
  )
}

// ──────────────────────────────────────────────────────── how it's bought ──

function bandLabel(band: { readonly min: number; readonly max: number | null }): string {
  if (band.min === 0 && band.max !== null) return t`sub ${countText(band.max)} lei`
  if (band.max === null) return t`peste ${countText(band.min)} lei`
  return t`${countText(band.min)} – ${countText(band.max)} lei`
}

export function HomeHowBand({ year, trends, bands }: { readonly year: number; readonly trends: ReadState<TrendsRead>; readonly bands: ReadState<readonly ValueBand[]> }) {
  const years = trends.data?.procedures ?? []
  const last = years.find((row) => row.year === year)
  const open = last ? procedureShare(last, PROCEDURE_OPEN) : null
  const unpublished = last ? procedureShare(last, PROCEDURE_UNPUBLISHED) : null
  return (
    <HomeBand id="cum" labelledBy="procurement-home-how-title">
      <HubSectionHead
        titleId="procurement-home-how-title"
        title={<Trans>Cum se cumpără</Trans>}
        lede={
          open !== null && unpublished !== null ? (
            <Trans>
              {percentText(open)} din contractele din {year} au fost atribuite prin licitație deschisă, {percentText(unpublished)} prin negociere fără anunț prealabil.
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
                  <ProcedureYears years={years} />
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
                <Trans>
                  Achizițiile directe sunt cumpărături sub pragurile legii, făcute fără licitație. Valori fără TVA; sunt numărate achizițiile care au o valoare publicată.
                </Trans>
              </p>
            </HubInfoNote>
          </div>
          <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1.5 text-xs text-muted-foreground">
            <LegendMark className="bg-muted-foreground/60">{t`câte achiziții`}</LegendMark>
            <LegendMark className="bg-primary">{t`valoarea lor`}</LegendMark>
          </div>
          <div className="mt-3">
            <Slot state={bands} pending={<ChartPending className="h-64" />}>
              {(data) => {
                const maxCount = Math.max(...data.map((band) => band.count ?? 0), 0)
                const maxValue = Math.max(...data.map((band) => band.value ?? 0), 0)
                return (
                  <ol className="divide-y divide-border/70 border-y border-border/70">
                    {data.map((band) => {
                      const search = valueBandSearch(band, year)
                      const body = (
                        <>
                          <span className="block text-sm text-foreground group-hover:underline group-hover:underline-offset-4">{bandLabel(band)}</span>
                          <BandBars band={band} maxCount={maxCount} maxValue={maxValue} />
                        </>
                      )
                      return (
                        <li key={band.min}>
                          {search ? (
                            <Link to="/procurement/analytics" search={search} className="group block px-1 py-2.5 transition-colors hover:bg-muted/40">
                              {body}
                            </Link>
                          ) : (
                            <div className="px-1 py-2.5">{body}</div>
                          )}
                        </li>
                      )
                    })}
                  </ol>
                )
              }}
            </Slot>
          </div>
        </div>
      </div>
    </HomeBand>
  )
}

// ──────────────────────────────────────────────────────────── the months ──

export function HomeMonthsBand({
  year,
  trends,
  national,
}: {
  readonly year: number
  readonly trends: ReadState<TrendsRead>
  /** The national read: the direct purchases' cutoff month and their year series. */ readonly national: ReadState<NationalRead>
}) {
  const read = national.data
  const grid = trends.data && read ? monthGrid(trends.data.months, read.cutoff.direct, read.directYears) : null
  const peak = grid ? peakMonth(grid, year) : null
  const failed = trends.isError || national.isError
  return (
    <HomeBand id="in-timp" labelledBy="procurement-home-months-title">
      <BandColumns
        head={
          <HubSectionHead
            titleId="procurement-home-months-title"
            title={
              <Trans>
                Achizițiile directe,
                <br />
                lună de lună
              </Trans>
            }
            lede={
              peak?.value != null ? (
                <Trans>
                  Luna cu cele mai mari achiziții directe din {year}: {monthText(peak.month)}, {moneyText(peak.value)}.
                </Trans>
              ) : undefined
            }
          />
        }
      >
        <div className="flex items-start justify-between gap-3">
          <p className={HUB_CAPTION_CLASS}>
            <Trans>Valoarea achizițiilor directe pe luni, lei, fără TVA</Trans>
          </p>
          {read?.cutoff.direct ? (
            <HubInfoNote>
              <p>{cutoffRuleText()}</p>
            </HubInfoNote>
          ) : null}
        </div>
        <div className="mt-1">
          {grid ? (
            <MonthHeat grid={grid} cutoff={read?.cutoff.direct ?? null} />
          ) : failed ? (
            <HubLoadError onRetry={trends.isError ? trends.retry : national.retry} />
          ) : (
            <ChartPending className="mt-3 h-72" />
          )}
        </div>
        <AnalyticsLink search={directMonthsSearch(year)}>
          <Trans>Lunile din {year}, în analize</Trans>
        </AnalyticsLink>
      </BandColumns>
    </HomeBand>
  )
}
