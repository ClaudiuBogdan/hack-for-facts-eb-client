import { useState, type ReactNode } from 'react'
import { Link } from '@tanstack/react-router'
import { plural, t } from '@lingui/core/macro'
import { Trans, useLingui } from '@lingui/react/macro'
import { ArrowDown } from 'lucide-react'
import { HUB_CAPTION_CLASS, HubLoadError, HubSectionHead } from '@/features/statistics/components/hub/hub-chrome'
import { HubInfoNote } from '@/features/statistics/components/hub/hub-info-note'
import { useLinkLanguage } from '@/lib/hooks/use-link-language'
import type { ProcurementHomeMoney } from '@/schemas/procurement-home'
import type { HomeCategoriesRead } from '../../api/procurement-home-api'
import { categoriesSearch, directMonthsSearch, valueBandSearch } from '../../lib/home-chart-links'
import { bigCountText, countText, lowerFirst, moneyFigure, moneyText, monthText, percentText, unitCount } from '../../lib/home-format'
import type { HomeAwards } from '../../lib/home-awards'
import type { NationalRead } from '../../lib/home-model'
import { PROCEDURE_OPEN, PROCEDURE_UNPUBLISHED, monthGrid, peakMonth, procedureShare, type SellersRead, type TrendsRead, type ValueBand } from '../../lib/home-trends'
import { whatLede } from '../../lib/home-text'
import { cutoffRuleText } from '../../lib/profile-period-text'
import { CompactRank } from '../profile/compact-rank'
import { Bone, HomeBand, ProvisionalMark, SHOW_MORE_CLASS } from './home-chrome'
import { BandBars, LegendMark, MonthHeat, ProcedureYears, Treemap } from './home-charts'
import { AnalyticsLink, ChartPending, MoneyToggle, Slot, type ReadState } from './home-parts'

/**
 * The front door's hero panel and the bands that lead with a chart: what the
 * money buys, how it is bought and when. Each stands on its own read, holds its shape while the read is pending and
 * says so with a retry when it fails.
 *
 * Every figure printed is one the API served for a bucket, a record or a
 * scope. A bar's or a tile's size is drawn from those figures; no share is
 * added to another and no count is divided by a total here.
 */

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
  // The `joint` group's share of the awarded value; none when the ranking fell back to counts, whose share is of contracts, not money.
  const joint = sellers.data?.ranking.rankedBy === 'value' ? sellers.data.joint : null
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
          figure={joint !== null ? percentText(joint, 0) : undefined}
          label={<Trans>din valoarea contractelor a fost câștigată de firme în asociere</Trans>}
          failed={sellers.isError || (sellers.data !== undefined && joint === null)}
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
  const rows = (categories.data?.[grain] ?? []).flatMap(({ category, value, count, share }) => (value !== null && value > 0 ? [{ key: category.key, label: i18n._(category.label), value, count, share }] : []))
  const title = money === 'contracte' ? t`Valoarea contractelor din ${year}, pe categorii` : t`Valoarea achizițiilor directe din ${year}, pe categorii`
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
          <MoneyToggle value={money} onChange={onMoney} />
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
              <>
                <Treemap
                  key={grain}
                  title={title}
                  items={rows.map((row) => ({
                    key: row.key,
                    label: row.label,
                    value: row.value,
                    figure: row.share !== null ? percentText(row.share) : moneyFigure(row.value),
                    shortFigure: row.share !== null ? percentText(row.share, 0) : '',
                    detail: `${moneyText(row.value)} · ${unitCount(grain, row.count)}`,
                  }))}
                />
                {rows.length > 0 ? <PhoneCategories key={`${grain}-list`} title={title} rows={rows} /> : null}
              </>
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

/** The categories a phone's tiles have no room to name: the first of them as a list under the drawing, the rest on demand. */
function PhoneCategories({
  title,
  rows,
}: {
  readonly title: string
  readonly rows: readonly { readonly key: string; readonly label: string; readonly value: number; readonly share: number | null }[]
}) {
  const [all, setAll] = useState(false)
  const count = rows.length
  const max = Math.max(...rows.map((row) => row.value))
  return (
    <div className="mt-4 sm:hidden">
      <CompactRank
        label={title}
        lines={(all ? rows : rows.slice(0, 5)).map((row) => ({
          key: row.key,
          name: row.label,
          note: row.share !== null ? percentText(row.share) : null,
          figure: moneyText(row.value),
          fraction: row.value / max,
        }))}
      />
      {count > 5 ? (
        <button type="button" aria-expanded={all} onClick={() => setAll(!all)} className={SHOW_MORE_CLASS}>
          {all ? <Trans>Arată mai puține</Trans> : plural(count, { few: 'Arată toate cele # categorii', other: 'Arată toate cele # de categorii' })}
        </button>
      ) : null}
    </div>
  )
}

// ──────────────────────────────────────────────────────── how it's bought ──

function bandLabel(band: { readonly min: number; readonly max: number | null }): string {
  if (band.min === 0 && band.max !== null) return t`sub ${countText(band.max)} lei`
  if (band.max === null) return t`peste ${countText(band.min)} lei`
  return t`${countText(band.min)} – ${countText(band.max)} lei`
}

export function HomeHowBand({ year, trends, bands }: { readonly year: number; readonly trends: ReadState<TrendsRead>; readonly bands: ReadState<readonly ValueBand[]> }) {
  const language = useLinkLanguage()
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
                  Achizițiile directe sunt cumpărături făcute fără licitație, sub pragurile legii, care diferă după tip și an și sunt mai mari la lucrări. Valori fără TVA; sunt numărate
                  achizițiile care au o valoare publicată.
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
                            <Link to="/procurement/analytics" search={{ ...search, ...language }} className="group block px-1 py-2.5 transition-colors hover:bg-muted/40">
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
