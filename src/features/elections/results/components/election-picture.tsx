import type { ReactNode } from 'react'
import { t } from '@lingui/core/macro'
import { Trans, useLingui } from '@lingui/react/macro'
import { IndicatorToggle } from '@/components/landing-skin/indicator-toggle'
import type { ElectionEvent } from '@/schemas/elections-catalog'
import { formatIsoDate } from '../../catalog/elections-catalog-text'
import type { ViewEntry } from '../hooks/use-election-views'
import { EntryState } from './election-results'
import { isDuel, seatPhasesOf } from '../lib/contenders'
import { seatGroups } from '../lib/chamber'
import { isMayoralties, type View } from '../lib/election-views'
import { sourceLabel } from '../lib/election-words'
import { Hemicycle, MayorSquares } from './election-marks'
import { Duel, HundredVotes, SeatPhases } from './result-marks'
import { ViewNotes } from './view-notes'

const seatsIn = (view: View) => view.rows.reduce((sum, row) => sum + (row.seats ?? 0), 0)
/** Fewer seats than this are no chamber: a by-election's five stand in a row. */
const SMALLEST_CHAMBER = 30
/** One body whose seats can be drawn one by one; „all the local councils” are three thousand bodies. */
const CHAMBERS: ReadonlySet<string> = new Set(['chamber', 'senate', 'european_parliament'])

function Card({ title, toggle, children }: { readonly title: ReactNode; readonly toggle?: ReactNode; readonly children: ReactNode }) {
  return (
    <div className="border bg-background p-5 shadow-sm sm:p-6">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-sm font-semibold tracking-tight">{title}</h2>
        {toggle}
      </div>
      {children}
    </div>
  )
}

/** Every question asked, in its place: its answer, or why there is none. */
export function ReferendumPicture({ entries, onRetry }: { readonly entries: readonly ViewEntry[]; readonly onRetry: () => void }) {
  const { i18n } = useLingui()
  return (
    <ol className="divide-y border bg-background shadow-sm">
      {entries.map((entry) => {
        const { source } = entry
        const label = sourceLabel(i18n, source)
        const question = source.kind === 'result' ? source.question : null
        return (
          <li key={source.key} className="p-5 sm:p-6">
            {entries.length > 1 ? (
              <p className="flex items-center gap-3 text-xs font-medium text-muted-foreground">
                {question ? label : null}
                {entry.state === 'served' ? <ViewNotes view={entry.view} /> : null}
              </p>
            ) : null}
            <h2 className="mb-5 mt-1 text-pretty text-base font-semibold leading-snug">{question ?? label}</h2>
            {entry.state !== 'served' ? <EntryState entry={entry} onRetry={onRetry} /> :
              isDuel(entry.view.rows) ? <Duel rows={entry.view.rows} /> : <p className="text-sm text-muted-foreground"><Trans>Răspunsurile nu au procente în date.</Trans></p>}
          </li>
        )
      })}
    </ol>
  )
}

/** The head’s picture of one result: the runoff’s two sides, a chamber, the mayoralties, or a hundred votes. */
export function ElectionPicture({ event, view, views, onOffice }: {
  readonly event: ElectionEvent
  readonly view: View
  readonly views: readonly View[]
  /** The other chamber, asked for: it is the page's address. */
  readonly onOffice: (office: string) => void
}) {
  const { i18n } = useLingui()
  const label = sourceLabel(i18n, view.source)
  if (isMayoralties(view.source)) {
    return (
      <Card title={<Trans>Primăriile, după lista câștigătoare</Trans>}>
        {/* The oldest editions name some forty lists, most with one town hall. */}
        <MayorSquares rows={view.source.kind === 'mayoralties' ? view.rows : seatGroups(view.rows)} />
      </Card>
    )
  }
  if (event.family === 'presidential' && isDuel(view.rows)) {
    return (
      <Card title={`${label}, ${formatIsoDate(i18n.locale, view.source.day.ballotDate)}`}>
        <Duel rows={view.rows} large />
      </Card>
    )
  }
  const chambers = views.filter((item) => item.source.office === 'chamber' || item.source.office === 'senate')
  const toggle =
    chambers.length > 1 ? (
      <IndicatorToggle
        label={t`Camera sau Senatul`}
        value={view.source.office}
        onChange={onOffice}
        options={chambers.map((item) => ({ key: item.source.office, label: item.source.office === 'chamber' ? t({ message: 'Camera', context: 'Chamber of Deputies, election kind' }) : t`Senatul` }))}
      />
    ) : undefined
  if (seatsIn(view) > 0 && CHAMBERS.has(view.source.office)) {
    return (
      <Card title={seatsIn(view) < SMALLEST_CHAMBER ? label : <Trans>Mandatele</Trans>} toggle={toggle}>
        {seatsIn(view) < SMALLEST_CHAMBER && view.result ? <SeatPhases phases={seatPhasesOf(view.result)} /> : <Hemicycle rows={view.rows} label={label} />}
      </Card>
    )
  }
  if (view.rows.some((row) => row.share === null)) {
    const phases = view.result && !CHAMBERS.has(view.source.office) ? seatPhasesOf(view.result) : []
    if (phases.length === 0) return null
    return (
      <Card title={label}>
        <SeatPhases phases={phases} top={8} />
      </Card>
    )
  }
  return (
    <Card title={<Trans>Din 100 de voturi valabile</Trans>} toggle={toggle}>
      <HundredVotes rows={view.rows} />
    </Card>
  )
}
