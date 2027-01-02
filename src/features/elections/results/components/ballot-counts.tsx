import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { HubInfoNote } from '@/features/statistics/components/hub/hub-info-note'
import type { ElectionResult, ElectionTurnoutMeasure } from '@/schemas/elections-catalog'
import { SuspectMark } from '../../analytics/components/analytics-charts'
import { useAnalyticsFormat } from '../../analytics/lib/analytics-format'
import { turnoutOf } from '../../catalog/contest-figures'

const measureLabels = (): Readonly<Record<ElectionTurnoutMeasure, string>> => ({
  registered: t`Înscriși pe liste`,
  voted: t`Au votat`,
  valid: t`Voturi valabile`,
  invalid: t`Voturi nule`,
  blank: t`Voturi albe`,
})
const MEASURES: readonly ElectionTurnoutMeasure[] = ['registered', 'voted', 'valid', 'invalid', 'blank']

/** Why the API gives no rate of participation: the two counts take in different people. */
function missingRateReason(result: ElectionResult): string {
  const registered = turnoutOf(result, 'registered')
  const voted = turnoutOf(result, 'voted')
  if (registered?.issues.includes('PROTOCOL_LIST_TOTAL')) return t`Formularul însumează mai multe liste, inclusiv rubrica pentru listele suplimentare. Totalul nu stabilește singur electoratul dinaintea votării.`
  if (registered?.includesDiaspora === false && voted?.includesDiaspora === true) return t`Registrul cuprinde listele din țară. Participanții includ și alegătorii care au votat în străinătate.`
  if (voted?.issues.includes('TURNOUT_INCLUDES_SUPPLEMENTARY_VOTERS')) return t`Participanții includ și alegători care au votat pe alte liste decât lista permanentă a zonei.`
  return t`Nu se calculează din aceste cifre.`
}

/** A referendum's participants over its valid and invalid votes: a gap in the source, said only where all three are settled. */
function unexplainedParticipants(result: ElectionResult): number {
  const rows = (['voted', 'valid', 'invalid'] as const).map((measure) => turnoutOf(result, measure))
  const [voted, valid, invalid] = rows
  if (!voted || !valid || !invalid) return 0
  const settled = rows.every((row) => row?.finality === 'final' && row.geographicCompleteness === 'complete' && row.status !== 'SUSPECT' && row.includesDiaspora === voted.includesDiaspora)
  return settled ? Number(voted.value) - Number(valid.value) - Number(invalid.value) : 0
}

/** From the lists to the ballots: the counts as served, the rate only where the API gives one. */
export function BallotCounts({ result, referendum, title }: { readonly result: ElectionResult; readonly referendum: boolean; readonly title?: string }) {
  const format = useAnalyticsFormat()
  const labels = measureLabels()
  const served = MEASURES.flatMap((measure) => {
    const row = turnoutOf(result, measure)
    return row ? [{ measure, value: Number(row.value), suspect: row.status === 'SUSPECT' }] : []
  })
  const missing = MEASURES.filter((measure) => !served.some((row) => row.measure === measure)).map((measure) => labels[measure].toLocaleLowerCase('ro'))
  const largest = Math.max(1, ...served.map((row) => row.value))
  const unexplained = referendum ? unexplainedParticipants(result) : 0
  const rate = result.participation
  return (
    <div data-testid="scrutin-prezenta">
      <h3 className="mb-4 text-sm font-semibold">
        {title ?? <Trans>De la liste la voturi</Trans>}
      </h3>
      <ol className="space-y-4 text-sm">
        {served.map((row) => (
          <li key={row.measure}>
            <div className="flex justify-between gap-4">
              <span>
                {labels[row.measure]}
                {row.suspect ? <SuspectMark /> : null}
              </span>
              <span className="tabular-nums text-muted-foreground">{format.n(row.value)}</span>
            </div>
            <div className="mt-1.5 h-2 bg-muted/60" aria-hidden="true">
              {row.value > 0 ? <div className="h-full rounded-r-[3px] bg-primary/80" style={{ width: `${Math.max(0.4, (100 * row.value) / largest)}%` }} /> : null}
            </div>
          </li>
        ))}
      </ol>
      <div className="mt-5 space-y-2 text-sm text-muted-foreground">
        {rate ? (
          <p>
            {t`Prezență: ${format.pct(Number(rate.percent) / 100, 2)}`} ({format.n(Number(rate.numerator))} / {format.n(Number(rate.denominator))})
          </p>
        ) : served.length > 0 ? (
          <p className="flex items-center gap-1">
            <Trans>Fără o rată a prezenței</Trans>
            <HubInfoNote label={t`De ce lipsește rata prezenței`}>{missingRateReason(result)}</HubInfoNote>
          </p>
        ) : null}
        {unexplained > 0 ? <p>{t`Participanți peste totalul voturilor valabile și nule: ${format.n(unexplained)}`}</p> : null}
        {missing.length > 0 ? <p>{t`Nu sunt în date: ${missing.join(', ')}.`}</p> : null}
        {turnoutOf(result, 'registered')?.issues.includes('ZERO_ORDINARY_STATION_RETURN') ? (
          <p>
            <Trans>În această zonă, o secție obișnuită figurează în arhivă cu zero alegători înscriși, zero voturi și zero buletine primite.</Trans>
          </p>
        ) : null}
      </div>
    </div>
  )
}
