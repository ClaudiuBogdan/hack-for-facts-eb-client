import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { IndicatorToggle } from '@/components/landing-skin/indicator-toggle'
import { HubSectionHead } from '@/features/statistics/components/hub/hub-chrome'
import type { ProcurementHomeLargest } from '@/schemas/procurement-home'
import { drawableMarks, type AwardMarks } from '../../lib/award-marks'
import { marksCaption } from '../../lib/award-marks-text'
import { HOME_LARGEST_AWARDS, type HomeAwards } from '../../lib/home-awards'
import { awardsSearch } from '../../lib/home-chart-links'
import { moneyText, monthText } from '../../lib/home-format'
import { analyticsSearch } from '../../lib/home-links'
import { MarkList } from '../awards/mark-list'
import { MarksHeading } from '../awards/marks-heading'
import { YearMarks } from '../awards/year-marks'
import { EMPTY_CLASS } from '../supplier/supplier-parts'
import { HomeBand, ProvisionalMark } from './home-chrome'
import { AnalyticsLink, ChartPending, Slot, type ReadState } from './home-parts'
import { AwardRows, PendingRows } from './home-rows'

/**
 * The largest contracts, once: of the year, with when they were signed and
 * how far apart they are, or of the newest month with enough data.
 */
export function HomeLargestBand({
  year,
  month,
  view,
  onView,
  awards,
  marks,
}: {
  readonly year: number
  /** The newest month with enough data; null when the source has none, undefined until the national read says. */
  readonly month: string | null | undefined
  readonly view: ProcurementHomeLargest
  readonly onView: (view: ProcurementHomeLargest) => void
  /** The largest of what is shown: the year's (the server's read, seeded) or the month's. */
  readonly awards: ReadState<HomeAwards>
  /** The year's largest as a drawing, the browser's own read; null when the API gives no order by value. */
  readonly marks: ReadState<AwardMarks | null>
}) {
  const ofYear = view === 'an'
  const words = ofYear ? String(year) : month ? monthText(month) : null
  // Where the API withholds the order by value, the rows are the newest: nothing is said of the largest.
  const newestFirst = awards.data?.newestFirst === true
  const largest = awards.data && !newestFirst ? (awards.data.rows[0]?.value ?? null) : null
  const drawing = ofYear && !newestFirst && marks.data !== null
  return (
    <HomeBand id="mari" labelledBy="procurement-home-largest-title">
      <HubSectionHead
        titleId="procurement-home-largest-title"
        title={newestFirst ? <Trans>Cele mai noi contracte</Trans> : <Trans>Cele mai mari contracte</Trans>}
        lede={
          largest !== null && words !== null ? (
            <>
              {ofYear ? (
                <Trans>
                  Cel mai mare din {words}: {moneyText(largest)}.
                </Trans>
              ) : (
                <Trans>
                  Cel mai mare publicat până acum din {words}: {moneyText(largest)}.
                </Trans>
              )}{' '}
              <ProvisionalMark plain />
            </>
          ) : drawing && marks.data ? (
            // The drawing alone still shows the contracts' money.
            <ProvisionalMark plain />
          ) : undefined
        }
        aside={
          month ? (
            <IndicatorToggle
              label={t`Perioada`}
              options={[
                { key: 'an', label: String(year) },
                { key: 'luna', label: monthText(month) },
              ]}
              value={view}
              onChange={onView}
            />
          ) : undefined
        }
      />
      <div className="mt-8 grid gap-10 lg:grid-cols-12 lg:gap-12" data-reveal>
        {drawing ? (
          <div className="min-w-0 lg:col-span-5">
            <Slot state={marks} pending={<ChartPending className="h-72" />}>
              {(read) => (read ? <YearDrawing marks={read} year={year} /> : null)}
            </Slot>
          </div>
        ) : null}
        <div className={drawing ? 'min-w-0 lg:col-span-7' : 'min-w-0 lg:col-span-12'}>
          <Slot state={awards} pending={<PendingRows plain shape="record" rows={HOME_LARGEST_AWARDS} />}>
            {(read) => <AwardsList read={read} words={words} />}
          </Slot>
          {words !== null ? (
            <AnalyticsLink search={ofYear ? awardsSearch(year) : analyticsSearch({ tip: 'contracte', perioada: `${month}..${month}`, dupa: 'inregistrari' })}>
              <Trans>Toate contractele din {words}</Trans>
            </AnalyticsLink>
          ) : null}
        </div>
      </div>
    </HomeBand>
  )
}

function YearDrawing({ marks, year }: { readonly marks: AwardMarks; readonly year: number }) {
  const caption = marksCaption(marks, drawableMarks(marks.rows).length, String(year))
  return (
    <>
      <MarksHeading caption={caption} />
      <YearMarks marks={marks.rows} from={`${year}-01`} label={caption} className="mt-6" />
      {/* The largest are listed beside the drawing: here, on demand, every one of its marks as a link. */}
      <MarkList marks={marks.rows} size={0} className="mt-2" />
    </>
  )
}

function AwardsList({ read, words }: { readonly read: HomeAwards; readonly words: string | null }) {
  if (read.unavailable) {
    return (
      <p className={EMPTY_CLASS}>
        <Trans>Lista contractelor atribuite nu e disponibilă acum.</Trans>
      </p>
    )
  }
  if (read.rows.length === 0) {
    return (
      <p className={EMPTY_CLASS}>
        <Trans>SEAP nu are încă contracte atribuite cu valoare în {words}.</Trans>
      </p>
    )
  }
  return (
    <>
      <AwardRows plain awards={read.rows} />
      {read.newestFirst ? (
        <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
          <Trans>Valoarea nu poate ordona lista acum: contractele din {words}, cele mai noi întâi.</Trans>
        </p>
      ) : null}
    </>
  )
}
