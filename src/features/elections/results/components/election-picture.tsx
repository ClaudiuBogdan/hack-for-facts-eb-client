import type { ReactNode } from 'react'
import { t } from '@lingui/core/macro'
import { Trans, useLingui } from '@lingui/react/macro'
import { IndicatorToggle } from '@/components/landing-skin/indicator-toggle'
import type { ElectionEvent } from '@/schemas/elections-catalog'
import { formatIsoDate } from '../../catalog/elections-catalog-text'
import { isDuel } from '../lib/contenders'
import { seatGroups } from '../lib/chamber'
import { isMayoralties, type View } from '../lib/election-views'
import { sourceLabel } from '../lib/election-words'
import { Hemicycle, MayorSquares } from './election-marks'
import { Duel, HundredVotes } from './result-marks'

const hasSeats = (view: View) => view.rows.some((row) => (row.seats ?? 0) > 0)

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

/** The head's picture, whichever the election has: the runoff's two sides, a chamber, the mayoralties, the answers, or a hundred votes. */
export function ElectionPicture({ event, view, views, onOffice }: {
  readonly event: ElectionEvent
  readonly view: View
  readonly views: readonly View[]
  /** The other chamber, asked for: it is the page's address. */
  readonly onOffice: (office: string) => void
}) {
  const { i18n } = useLingui()
  const label = sourceLabel(i18n, view.source)
  if (event.family === 'referendum') {
    return (
      <ol className="divide-y border bg-background shadow-sm">
        {views.map((item) => (
          <li key={item.source.key} className="p-5 sm:p-6">
            {views.length > 1 ? <p className="text-xs font-medium text-muted-foreground">{sourceLabel(i18n, item.source)}</p> : null}
            <h2 className="mb-5 mt-1 text-pretty text-base font-semibold leading-snug">{(item.source.kind === 'result' ? item.source.question : null) ?? sourceLabel(i18n, item.source)}</h2>
            {isDuel(item.rows) ? <Duel rows={item.rows} /> : <p className="text-sm text-muted-foreground"><Trans>Răspunsurile nu au procente în date.</Trans></p>}
          </li>
        ))}
      </ol>
    )
  }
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
  if (hasSeats(view)) {
    return (
      <Card title={<Trans>Mandatele</Trans>} toggle={toggle}>
        <Hemicycle rows={view.rows} label={label} />
      </Card>
    )
  }
  if (view.rows.some((row) => row.share === null)) return null
  return (
    <Card title={<Trans>Din 100 de voturi valabile</Trans>} toggle={toggle}>
      <HundredVotes rows={view.rows} />
    </Card>
  )
}
