import { daSuppliersUnavailableText } from '../../lib/withheld-party'
import { useState } from 'react'
import type { ReactNode } from 'react'
import { Link } from '@tanstack/react-router'
import { plural, t } from '@lingui/core/macro'
import { Trans, useLingui } from '@lingui/react/macro'
import { IndicatorToggle } from '@/components/landing-skin/indicator-toggle'
import { HubLoadError, HubSectionHead } from '@/features/statistics/components/hub/hub-chrome'
import type { ProcurementHomeMoney, ProcurementHomeSellers } from '@/schemas/procurement-home'
import type { HomeCategoriesRead } from '../../api/procurement-home-api'
import type { NationalRead } from '../../lib/home-model'
import { consortiumLede, whatLede } from '../../lib/home-text'
import { HOME_LARGEST_AWARDS, type HomeAwards } from '../../lib/home-awards'
import { startSearches } from '../../lib/home-links'
import { HomeBand, ProvisionalMark, SHOW_MORE_CLASS, ShowMorePending, TextPending, type NationalState } from './home-chrome'
import { AwardRows, CategoryRows, PARTY_ROWS, PartyRows, PendingRows } from './home-rows'

/** A lede about contract money carries its provisional mark beside it. */
function withMark(text: string | null): ReactNode {
  return text ? (
    <>
      {text} <ProvisionalMark plain />
    </>
  ) : null
}

/** Enough categories to cover most of the money; the rest one click away. */
const CATEGORY_ROWS = 8

/** A money lede while its read is pending: the five lines these ledes take, six on a phone. */
const MONEY_LEDE_PENDING = <TextPending lines={5} narrow={6} />

interface ReadState<T> {
  readonly data: T | undefined
  readonly isError: boolean
  readonly retry: () => void
}

// ─────────────────────────────────────────────────── where the money goes ──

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
  const [open, setOpen] = useState(false)
  const grain = money === 'contracte' ? 'contract' : 'direct'
  const rows = categories.data?.[grain] ?? []
  return (
    <HomeBand id="ce" labelledBy="procurement-home-what-title">
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        <div className="lg:col-span-5">
          <HubSectionHead
            titleId="procurement-home-what-title"
            title={
              <Trans>
                Pe ce se duc
                <br />
                banii publici
              </Trans>
            }
            lede={categories.data ? withMark(whatLede(categories.data, year, i18n)) : categories.isError ? null : MONEY_LEDE_PENDING}
          />
        </div>
        <div className="lg:col-span-6 lg:col-start-7" data-reveal>
          <div className="sm:w-fit">
            <IndicatorToggle
              label={t`Banii din`}
              options={[
                { key: 'contracte', label: t`Contracte` },
                { key: 'directe', label: t`Achiziții directe` },
              ]}
              value={money}
              onChange={onMoney}
            />
          </div>
          {categories.isError && !categories.data ? (
            <div className="mt-5">
              <HubLoadError onRetry={categories.retry} />
            </div>
          ) : categories.data ? (
            <>
              <CategoryRows plain key={grain} className="mt-5" rows={open ? rows : rows.slice(0, CATEGORY_ROWS)} grain={grain} />
              {rows.length > CATEGORY_ROWS ? (
                <button
                  type="button"
                  onClick={() => setOpen((value) => !value)}
                  className={SHOW_MORE_CLASS}
                  aria-expanded={open}
                >
                  {open ? <Trans>Arată mai puține</Trans> : plural(rows.length, { few: 'Toate cele # categorii', other: 'Toate cele # de categorii' })}
                </button>
              ) : null}
            </>
          ) : (
            <>
              <PendingRows plain className="mt-5" shape="category" rows={CATEGORY_ROWS} />
              <ShowMorePending className="w-44" />
            </>
          )}
          <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
            {money === 'contracte' ? (
              <>
                <Trans>Valoarea atribuită a contractelor din {year}.</Trans> <ProvisionalMark plain />
              </>
            ) : (
              <Trans>Valoarea achizițiilor directe din {year}, fără TVA.</Trans>
            )}{' '}
            <Trans>Categoriile grupează codurile CPV ale achizițiilor.</Trans>
          </p>
        </div>
      </div>
    </HomeBand>
  )
}

// ─────────────────────────────────────────────────────────── who sells ──

export function HomeSellersBand({
  year,
  read,
  national,
  sellers,
  onSellers,
  awards,
}: {
  readonly year: number
  /** Absent while the national read is pending or failed: the band stands on the largest contracts. */
  readonly read: NationalRead | undefined
  /** The national read failed: the direct sellers come from it. */
  readonly national: NationalState
  readonly sellers: ProcurementHomeSellers
  readonly onSellers: (sellers: ProcurementHomeSellers) => void
  /** The year's largest contract awards: a read of their own, which stands whatever the national read does. */
  readonly awards: ReadState<HomeAwards>
}) {
  return (
    <HomeBand id="cine-vinde" labelledBy="procurement-home-sellers-title">
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        <div className="lg:col-span-5">
          <HubSectionHead
            titleId="procurement-home-sellers-title"
            title={
              <Trans>
                Firmele care
                <br />
                vând statului
              </Trans>
            }
            lede={read ? withMark(consortiumLede(read, read.roadsConsortium)) : national.isError ? null : MONEY_LEDE_PENDING}
          />
        </div>
        <div className="lg:col-span-6 lg:col-start-7" data-reveal>
          <div className="sm:w-fit">
            <IndicatorToggle
              label={t`Arată`}
              options={[
                { key: 'contracte', label: t`Cele mai mari contracte` },
                { key: 'directe', label: t`Achiziții directe` },
              ]}
              value={sellers}
              onChange={onSellers}
            />
          </div>
          {sellers === 'directe' ? (
            read ? (
              read.directSellers ? (
                <PartyRows plain className="mt-5" ranking={read.directSellers} grain="direct" kind="supplier" year={year} />
              ) : (
                <p className="mt-5 border-y py-4 text-sm text-muted-foreground">{daSuppliersUnavailableText()}</p>
              )
            ) : national.isError ? (
              <div className="mt-5">
                <HubLoadError onRetry={national.retry} />
              </div>
            ) : (
              <PendingRows plain className="mt-5" shape="party" rows={PARTY_ROWS} />
            )
          ) : awards.isError && !awards.data ? (
            <div className="mt-5">
              <HubLoadError onRetry={awards.retry} />
            </div>
          ) : awards.data ? (
            awards.data.unavailable ? (
              <p className="mt-5 border-y py-4 text-sm text-muted-foreground">
                <Trans>Lista contractelor atribuite nu e disponibilă acum.</Trans>
              </p>
            ) : awards.data.rows.length > 0 ? (
              <AwardRows plain className="mt-5" awards={awards.data.rows} />
            ) : (
              <p className="mt-5 border-y py-4 text-sm text-muted-foreground">
                <Trans>SEAP nu are încă contracte atribuite cu valoare în {year}.</Trans>
              </p>
            )
          ) : (
            <PendingRows plain className="mt-5" shape="record" rows={HOME_LARGEST_AWARDS} />
          )}
          {sellers === 'directe' ? (
            <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
              {read?.directSellers?.rankedBy === 'count' ? (
                <Trans>Firmele, după numărul vânzărilor directe din {year}: cumpărături mici, fără licitație.</Trans>
              ) : (
                <Trans>Firmele, după valoarea vânzărilor directe din {year}, fără TVA: cumpărături mici, fără licitație.</Trans>
              )}
            </p>
          ) : (
            <AwardsCaption year={year} awards={awards.data} />
          )}
        </div>
      </div>
    </HomeBand>
  )
}


/**
 * Under the largest contracts: the whole list in the analytics page (its
 * records tab opens by value), and what the rows are — the year's awards by
 * their published value, provisional; an association's value is the whole
 * contract's, never split among its firms.
 */
function AwardsCaption({ year, awards }: { readonly year: number; readonly awards: HomeAwards | undefined }) {
  const joint = awards?.rows.some((award) => award.joint) ?? false
  return (
    <>
      <Link to="/procurement/analytics" search={startSearches(year).awards} className={SHOW_MORE_CLASS}>
        <Trans>Vezi toate în analiză</Trans>
      </Link>
      <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
        {awards?.newestFirst ? (
          <Trans>Valoarea nu poate ordona lista acum: contractele atribuite în {year}, cele mai noi întâi.</Trans>
        ) : (
          <Trans>Contractele atribuite în {year}, după valoarea publicată.</Trans>
        )}{' '}
        {joint ? (
          <>
            <Trans>Valoarea e a întregului contract; la o asociere de firme, SEAP nu publică partea fiecăreia.</Trans>{' '}
          </>
        ) : null}
        <ProvisionalMark plain />
      </p>
    </>
  )
}
