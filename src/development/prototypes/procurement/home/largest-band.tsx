import { useState } from 'react'
import { Link } from '@tanstack/react-router'
import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { ArrowUpRight } from 'lucide-react'
import { IndicatorToggle } from '@/components/landing-skin/indicator-toggle'
import { AwardRows } from '@/features/procurement/components/home/home-rows'
import { ProvisionalMark } from '@/features/procurement/components/home/home-chrome'
import { HomeBand } from '@/features/procurement/components/home/home-section-nav'
import { EMPTY_CLASS, OUT_LINK_CLASS } from '@/features/procurement/components/supplier/supplier-parts'
import type { HomeAwards } from '@/features/procurement/lib/home-awards'
import { countText, moneyText, monthText } from '@/features/procurement/lib/home-format'
import { analyticsSearch } from '@/features/procurement/lib/home-links'
import { HUB_CAPTION_CLASS, HubPending, HubSectionHead } from '@/features/statistics/components/hub/hub-chrome'
import type { Marks } from '../shared/award-rows'
import { MarkList } from '../shared/mark-list'
import { YearMarks } from '../shared/year-marks'

const LISTED = 6

/**
 * The largest contracts, once: of the year, with when they were signed and
 * how far apart they are, or of the newest whole month.
 */
export function LargestBand({ year, month, ofYear, ofMonth, marks }: { readonly year: number; readonly month: string | null; readonly ofYear: HomeAwards | undefined; readonly ofMonth: HomeAwards | undefined; readonly marks: Marks | null | undefined }) {
  const [when, setWhen] = useState<'year' | 'month'>('year')
  const shown = when === 'year' ? ofYear : ofMonth
  // Where the API withholds the order by value, the rows are the newest: nothing is said of the largest.
  const first = shown && !shown.newestFirst ? (shown.rows[0]?.value ?? null) : null
  const words = when === 'year' ? String(year) : month ? monthText(month) : ''
  return (
    <HomeBand id="mari" labelledBy="home-largest-title">
      <HubSectionHead
        titleId="home-largest-title"
        title={<Trans>Cele mai mari contracte</Trans>}
        lede={
          first !== null ? (
            <>
              <Trans>
                Cel mai mare din {words}: {moneyText(first)}.
              </Trans>{' '}
              <ProvisionalMark plain />
            </>
          ) : undefined
        }
        aside={
          month ? (
            <IndicatorToggle
              label={t`Perioada`}
              options={[
                { key: 'year', label: String(year) },
                { key: 'month', label: monthText(month) },
              ]}
              value={when}
              onChange={setWhen}
            />
          ) : undefined
        }
      />
      <div className="mt-8 grid gap-10 lg:grid-cols-12 lg:gap-12">
        {when === 'year' && marks && marks.rows.length > 0 ? (
          <div className="min-w-0 lg:col-span-5">
            <h3 className={HUB_CAPTION_CLASS}>
              <Trans>
                Primele {countText(marks.rows.length)} din {countText(marks.total)}
              </Trans>
            </h3>
            <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
              <Trans>Fiecare punct e un contract. Pe scara din stânga, fiecare treaptă e de zece ori mai mare.</Trans>
            </p>
            <YearMarks marks={marks.rows} from={`${year}-01`} label={t`Cele mai mari contracte din ${year}, după dată și valoare`} className="mt-6" />
            <MarkList marks={marks.rows} size={0} className="mt-2" />
          </div>
        ) : null}
        <div className={when === 'year' ? 'min-w-0 lg:col-span-7' : 'min-w-0 lg:col-span-12'}>
          {!shown ? (
            <HubPending rows={LISTED * 2} />
          ) : shown.unavailable || shown.rows.length === 0 ? (
            <p className={EMPTY_CLASS}>
              <Trans>Lista contractelor atribuite nu e disponibilă acum.</Trans>
            </p>
          ) : (
            <AwardRows plain awards={shown.rows.slice(0, LISTED)} />
          )}
          {shown?.newestFirst ? (
            <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
              <Trans>Valoarea nu poate ordona lista acum: contractele din {words}, cele mai noi întâi.</Trans>
            </p>
          ) : null}
          <Link to="/procurement/analytics" search={analyticsSearch({ tip: 'contracte', perioada: when === 'year' ? year : `${month}..${month}`, dupa: 'inregistrari' })} className={`mt-3 ${OUT_LINK_CLASS}`}>
            <Trans>Toate contractele din {words}</Trans>
            <ArrowUpRight className="size-3.5" aria-hidden="true" />
          </Link>
        </div>
      </div>
    </HomeBand>
  )
}
