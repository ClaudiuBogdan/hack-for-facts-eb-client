import { isSingleSeatOffice, printedCandidate } from '../lib/ballot-candidate'
import type { ReactNode } from 'react'
import { t } from '@lingui/core/macro'
import { Trans, useLingui } from '@lingui/react/macro'
import { cn } from '@/lib/utils'
import type { ElectionResult, ElectionTally } from '@/schemas/elections-catalog'
import { CompetitorName, ElectionsFactList, type ElectionsFact } from './catalog-parts'
import { mandatesByPhase, turnoutOf, votesOf } from './contest-figures'
import { allocationPhaseLabel, formatCount, formatPercent, isReferendumBallot } from './elections-catalog-text'

/** A result as tables and facts: the election page's national totals, until that page is redrawn (step 2 of the December 2026 design). */
export function ElectionResultFigures({result, office}: {readonly result: ElectionResult; readonly office: string}) {
  const referendum = isReferendumBallot(office)
  return <>
    <VotesTable tallies={votesOf(result)} office={office} />
    {referendum ? null : <Mandates result={result} office={office} />}
    <TurnoutFacts result={result} referendum={referendum} />
  </>
}

function SuspectMark({ tally }: { readonly tally: Pick<ElectionTally, 'status'> }) {
  if (tally.status !== 'SUSPECT') return null
  return (
    <span className="ml-2 text-xs text-amber-800 dark:text-amber-300">
      <Trans>defect cunoscut</Trans>
    </span>
  )
}

function TallyName({ tally, office }: { readonly tally: ElectionTally; readonly office: string }) {
  const candidate = isSingleSeatOffice(office) ? tally.candidate : null
  if (candidate && tally.competitor.kind === 'independent') return <CompetitorName competitor={{ ...tally.competitor, label: candidate.label }} />
  return printedCandidate(candidate, tally.competitor) ?? <CompetitorName competitor={tally.competitor} />
}

const CELL = 'px-1 py-2.5 align-baseline'

function VotesTable({ tallies, office }: { readonly tallies: readonly ElectionTally[]; readonly office: string }) {
  const { i18n } = useLingui()
  if (tallies.length === 0) {
    return (
      <p className="mt-6 border-y border-border/70 py-6 text-sm text-muted-foreground">
        <Trans>Voturile nu sunt în date.</Trans>
      </p>
    )
  }
  return (
    <div className="mt-6 overflow-x-auto">
      <table className="w-full min-w-[20rem] border-y border-border/70 text-sm">
        <caption className="sr-only">{t`Voturile, în ordinea din date`}</caption>
        <thead>
          <tr className="border-b border-border/70 text-left text-xs text-muted-foreground">
            <th scope="col" className={cn(CELL, 'font-medium')}>
              {tallies.some(tally => tally.competitor.kind === 'ballot_option') ? <Trans>Opțiune</Trans> : <Trans>Competitor</Trans>}
            </th>
            <th scope="col" className={cn(CELL, 'text-right font-medium')}>
              <Trans>Voturi</Trans>
            </th>
            <th scope="col" className={cn(CELL, 'text-right font-medium')}>
              <Trans>Procent</Trans>
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border/70">
          {tallies.map((tally, index) => (
            <tr key={index}>
              <th scope="row" className={cn(CELL, 'text-left font-normal')}>
                <TallyName tally={tally} office={office} />
                <SuspectMark tally={tally} />
              </th>
              <td className={cn(CELL, 'text-right tabular-nums')}>{formatCount(i18n.locale, tally.value)}</td>
              <td className={cn(CELL, 'text-right tabular-nums text-muted-foreground')}>
                {tally.share ? formatPercent(i18n.locale, tally.share.percent) : <span aria-label={t`Fără procent`}>–</span>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

/** Mandates per phase, each phase on its own: phases are never summed. Nothing when the data holds none (the notes say so). */
function Mandates({ result, office }: { readonly result: ElectionResult; readonly office: string }) {
  const { i18n } = useLingui()
  const phases = mandatesByPhase(result)
  if (phases.length === 0) return null
  return (
    <div className="mt-6 space-y-3">
      {result.tallies.some((row) => row.measure === 'mandates' && row.issues.includes('EUROPEAN_SEAT_EFFECTIVE_2020')) ? (
        <p className="text-sm text-muted-foreground"><Trans>BEC a repartizat 33 de mandate. La ședința constitutivă, România avea 32 de eurodeputați, dintre care opt ai PSD. Victor Negrescu a preluat al nouălea mandat al PSD la 1 februarie 2020, după retragerea Regatului Unit din Uniunea Europeană.</Trans></p>
      ) : null}
      {phases.some(group => group.tallies.some(row => row.issues.includes('EDITION_FINAL_ALLOCATION'))) ? (
        <p className="text-sm text-muted-foreground"><Trans>Mandatele reprezintă alocarea finală pentru întreaga ediție, cu toate zilele de vot.</Trans></p>
      ) : null}
      {phases.map((group) => {
        const phase = allocationPhaseLabel(i18n, group.phase)
        return (
          <div key={group.phase} className="text-sm">
            <h3 className="text-xs font-semibold text-muted-foreground">
              <Trans>Mandate, {phase}</Trans>
            </h3>
            <ul className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1">
              {group.tallies.map((tally, index) => (
                <li key={index}>
                  <TallyName tally={tally} office={office} />{' '}
                  <span className="font-medium tabular-nums">{formatCount(i18n.locale, tally.value)}</span>
                  <SuspectMark tally={tally} />
                </li>
              ))}
            </ul>
          </div>
        )
      })}
    </div>
  )
}

function TurnoutFacts({ result, referendum }: { readonly result: ElectionResult; readonly referendum: boolean }) {
  const { i18n } = useLingui()
  const figure = (measure: Parameters<typeof turnoutOf>[1]): ReactNode => {
    const found = turnoutOf(result, measure)
    if (!found) return null
    return (
      <>
        <span className="tabular-nums">{formatCount(i18n.locale, found.value)}</span>
        <SuspectMark tally={found} />
      </>
    )
  }
  const missing = <Trans>Nu e în date</Trans>
  const voted = turnoutOf(result, 'voted')
  const valid = turnoutOf(result, 'valid')
  const invalid = turnoutOf(result, 'invalid')
  const difference = referendum && voted && valid && invalid &&
    [voted, valid, invalid].every(row => row.finality === 'final' && row.geographicCompleteness === 'complete' && row.status !== 'SUSPECT' && row.includesDiaspora === voted.includesDiaspora)
    ? BigInt(voted.value) - BigInt(valid.value) - BigInt(invalid.value)
    : 0n
  const registered = turnoutOf(result, 'registered')
  let missingParticipation = <Trans>Nu se calculează din aceste cifre</Trans>
  if (registered?.issues.includes('PROTOCOL_LIST_TOTAL')) {
    missingParticipation = <Trans>Formularul însumează mai multe liste, inclusiv rubrica pentru listele suplimentare. Totalul nu stabilește singur electoratul dinaintea votării.</Trans>
  } else if (registered?.includesDiaspora === false && voted?.includesDiaspora === true) {
    missingParticipation = <Trans>Registrul cuprinde listele din țară. Participanții includ și alegătorii care au votat în străinătate.</Trans>
  } else if (voted?.issues.includes('TURNOUT_INCLUDES_SUPPLEMENTARY_VOTERS')) {
    missingParticipation = <Trans>Participanții includ și alegători care au votat pe alte liste decât lista permanentă a zonei.</Trans>
  }
  const facts: readonly ElectionsFact[] = [
    { label: <Trans>Înscriși pe liste</Trans>, value: figure('registered'), missing },
    { label: <Trans>Au votat</Trans>, value: figure('voted'), missing },
    {
      label: <Trans>Prezență</Trans>,
      value: result.participation ? <span className="tabular-nums">{formatPercent(i18n.locale, result.participation.percent)} ({formatCount(i18n.locale, result.participation.numerator)} / {formatCount(i18n.locale, result.participation.denominator)})</span> : null,
      missing: missingParticipation,
    },
    { label: <Trans>Voturi valabile</Trans>, value: figure('valid'), missing },
    { label: <Trans>Voturi nule</Trans>, value: figure('invalid'), missing },
    { label: <Trans>Voturi albe</Trans>, value: figure('blank'), missing },
    ...(difference > 0n ? [{ label: <Trans>Participanți peste totalul voturilor valabile și nule</Trans>, value: formatCount(i18n.locale, difference.toString()) }] : []),
  ]
  return (
    <div className="mt-10">
      <h3 className="text-sm font-semibold text-foreground">
        <Trans>Prezența la vot</Trans>
      </h3>
      {registered?.issues.includes('ZERO_ORDINARY_STATION_RETURN') ? (
        <p className="mt-2 text-sm text-muted-foreground"><Trans>În această zonă, o secție obișnuită figurează în arhivă cu zero alegători înscriși, zero voturi și zero buletine primite.</Trans></p>
      ) : null}
      <ElectionsFactList className="mt-4" facts={facts} />
    </div>
  )
}
