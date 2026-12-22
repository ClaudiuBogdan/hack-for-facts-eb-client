import { t } from '@lingui/core/macro'
import { Trans, useLingui } from '@lingui/react/macro'
import { CaveatsMarker } from '@/features/public-enterprises/components/hub/hub-parts'
import type { ElectionOccurrence } from '@/schemas/elections-catalog'
import type { ElectionResultTarget } from '../../api/elections-catalog-api'
import { ElectionsLoadError } from '../../catalog/catalog-parts'
import { useContestNotes } from '../../catalog/contest-figures'
import { useElectionResult } from '../../hooks/use-elections-catalog'
import { contendersOf } from '../lib/contenders'
import { officeFigures } from '../lib/election-views'
import { BallotCounts } from './ballot-counts'
import { ResultLoading } from './result-frame'
import { Ranking } from './result-marks'
import { ResultNotes } from './result-notes'

/** The offices whose figures in București are the sectors': the Capital's own two have contests of their own. */
const SECTOR_OFFICES: ReadonlySet<string> = new Set(['mayor', 'local_council'])

export function SectorsNote({ county, office, className }: { readonly county: string | undefined; readonly office: string; readonly className?: string }) {
  if (county !== 'B' || !SECTOR_OFFICES.has(office)) return null
  return (
    <p className={className}>
      <Trans>În București, aceste rezultate privesc sectoarele. Primarul general și Consiliul General au scrutine separate.</Trans>
    </p>
  )
}

/** Every figure of one office inside one county: its lists, its ballots and what qualifies them. */
export function OfficeCountyResult({ target, day }: { readonly target: ElectionResultTarget; readonly day: ElectionOccurrence }) {
  const { i18n } = useLingui()
  const query = useElectionResult(target)
  const result = query.data && officeFigures(target.office, query.data)
  const notes = useContestNotes(i18n, { status: day.status, office: target.office }, result, 'office')
  if (result === null) {
    return (
      <p role="status" className="text-sm text-muted-foreground">
        <Trans>Totalurile pentru această selecție nu sunt disponibile în date.</Trans>
      </p>
    )
  }
  if (!result) {
    return query.isError ? (
      <ElectionsLoadError onRetry={() => void query.refetch()}>
        <Trans>Totalurile nu s-au încărcat.</Trans>
      </ElectionsLoadError>
    ) : (
      <ResultLoading className="h-64" />
    )
  }
  const rows = contendersOf(result, target.office, true)
  const bySeats = rows.length > 0 && rows.every((row) => row.votes === null)
  return (
    <div>
      <div className="mb-6 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-muted-foreground empty:hidden">
        {bySeats ? <p>{t`Voturile nu sunt în date; ordinea este după mandate.`}</p> : null}
        <CaveatsMarker notes={notes} />
      </div>
      <ResultNotes result={result} />
      <div className="grid grid-cols-1 gap-x-14 gap-y-12 lg:grid-cols-12">
        <div className="min-w-0 lg:col-span-7">
          <Ranking rows={rows} top={8} townHalls={target.office === 'mayor'} />
        </div>
        {result.turnout.length > 0 ? (
          <div className="min-w-0 lg:col-span-5">
            <BallotCounts result={result} referendum={false} />
          </div>
        ) : null}
      </div>
    </div>
  )
}
