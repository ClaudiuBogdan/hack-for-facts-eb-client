import { Link } from '@tanstack/react-router'
import { t } from '@lingui/core/macro'
import { useInView } from 'react-intersection-observer'
import { HomeBand } from '@/features/procurement/components/home/home-section-nav'
import { HubSectionHead } from '@/features/statistics/components/hub/hub-chrome'
import { HubInfoNote } from '@/features/statistics/components/hub/hub-info-note'
import type { ElectionEvent } from '@/schemas/elections-catalog'
import { PhasePair } from '../../analytics/components/analytics-charts'
import { useLocalMandates, usePartyResults, usePresident2025, useTurnoutDays } from '../../analytics/hooks/use-elections-analytics'
import { useAnalyticsFormat } from '../../analytics/lib/analytics-format'
import { lineLabel, ordered, type LineCount } from '../../analytics/lib/lines'
import { mandateNotes } from '../../analytics/lib/mandate-notes'
import type { LocalMandates } from '../../analytics/lib/mandates'
import type { Ballot, PartyResults } from '../../analytics/lib/parties'
import type { PresidentRound } from '../../analytics/lib/president'
import { dayDate } from '../../analytics/lib/turnout-days'
import { EVENT_SEARCH, analyticsSearch, isAnnulledEvent } from '../lib/front-door'
import { BandMore, BandPending, ShareBars, StackBar, type ShareRow } from './front-door-parts'

/** A lazy band starts its reads this far before it scrolls into view. */
const NEAR = '800px 0px'
const FAILED = 'mt-10 text-sm text-muted-foreground'

/** A ballot's largest named lines, with the same line's share at the earlier election where it ran. */
function shareRows(now: Ballot, before: Ballot | null, top = 6): readonly ShareRow[] {
  const shareOf = (ballot: Ballot, line: LineCount['line']) => {
    const row = ballot.votes.find((vote) => vote.line === line)
    return row && ballot.whole > 0 ? row.value / ballot.whole : undefined
  }
  return ordered(now.votes)
    .filter((row) => row.line !== 'other')
    .slice(0, top)
    .map((row) => ({ key: row.line, name: lineLabel(row.line), line: row.line, share: now.whole > 0 ? row.value / now.whole : 0, before: before ? shareOf(before, row.line) : undefined, suspect: row.suspect }))
}

function Chamber({ title, now, before, seatsLabel }: { readonly title: string; readonly now: Ballot | null; readonly before: Ballot | null; readonly seatsLabel: string }) {
  const format = useAnalyticsFormat()
  return (
    <section aria-label={title}>
      <h3 className="mb-4 text-sm font-medium">{title}</h3>
      {now ? (
        <>
          <ShareBars rows={shareRows(now, before)} pct={(share) => format.pct(share)} threshold beforeYear="2020" />
          {now.seats ? (
            <div className="mt-8">
              <StackBar rows={now.seats} label={seatsLabel} />
            </div>
          ) : null}
        </>
      ) : (
        <p className="text-sm text-muted-foreground">{t`Rezultatul nu e în date.`}</p>
      )}
    </section>
  )
}

/** The Parliament elected in 2024: the Chamber and the Senate, their shares against 2020's and their mandates. */
export function ParliamentBand({ initial }: { readonly initial?: PartyResults }) {
  const results = usePartyResults(true, initial)
  const data = results.data
  const notes = [
    ...(data?.c2024?.missingVotes.length || data?.s2024?.missingVotes.length ? [t`Unele județe lipsesc din totalurile naționale.`] : []),
    ...(data && (!data.c2024?.verified || !data.s2024?.verified) ? [t`Nu toate rândurile sunt încă verificate de platformă.`] : []),
  ]
  return (
    <HomeBand id="parlament" labelledBy="alegeri-parlament-titlu">
      <HubSectionHead
        titleId="alegeri-parlament-titlu"
        title={t`Parlamentul votat în 2024`}
        lede={
          <>
            {t`Voturile la Camera Deputaților și la Senat. Linia subțire marchează pragul de 5%, semnul scurt ponderea din 2020.`}{' '}
            <HubInfoNote>
              {[t`Ponderile sunt din voturile valabile. Semnul scurt e al aceleiași linii de partid în 2020: un partid după cheia lui, o listă după numele de pe buletin (Alianța USR PLUS continuă linia USR).`, ...notes].join(' ')}
            </HubInfoNote>
          </>
        }
        aside={
          <BandMore
            link={(className, children) => (
              <Link to="/alegeri/$electionKey" params={{ electionKey: 'ro:parliamentary:2024' }} search={{ ...EVENT_SEARCH, total: 'chamber' }} hash="rezultate-nationale" className={className}>
                {children}
              </Link>
            )}
          >
            {t`Rezultatele naționale complete`}
          </BandMore>
        }
      />
      {results.isPending ? <BandPending>{t`Aici apar voturile și mandatele la Cameră și la Senat, 2024 față de 2020.`}</BandPending> : null}
      {results.isError ? <p className={FAILED}>{t`Nu am putut citi rezultatele. Reîncearcă peste câteva secunde.`}</p> : null}
      {data ? (
        <div className="mt-10 grid grid-cols-1 gap-10 lg:grid-cols-2">
          <Chamber title={t`Camera Deputaților`} now={data.c2024} before={data.c2020} seatsLabel={t`Mandate la Cameră`} />
          <Chamber title={t`Senatul`} now={data.s2024} before={data.s2020} seatsLabel={t`Mandate la Senat`} />
        </div>
      ) : null}
    </HomeBand>
  )
}

/** The local elections of 9 June 2024: mayors, local councillors and the county councils' two allocations. */
export function LocalBand({ initial }: { readonly initial?: LocalMandates }) {
  const mandates = useLocalMandates(initial)
  const data = mandates.data
  const notes = data ? mandateNotes(data) : null
  return (
    <HomeBand id="primarii" labelledBy="alegeri-primarii-titlu">
      <HubSectionHead
        titleId="alegeri-primarii-titlu"
        title={t`Primăriile și consiliile, 2024`}
        lede={
          <>
            {t`Mandatele pe partide la scrutinul din 9 iunie 2024. Consiliile județene au două repartizări, arătate alăturat.`}
            {notes && notes.alerts.length + notes.facts.length > 0 ? (
              <>
                {' '}
                <HubInfoNote>{[...notes.alerts, ...notes.facts].join(' ')}</HubInfoNote>
              </>
            ) : null}
          </>
        }
        aside={
          <BandMore link={(className, children) => <Link to="/alegeri/analize" search={analyticsSearch('mandate', 'primarii') as never} className={className}>{children}</Link>}>
            {t`Mandatele, pe județe și localități`}
          </BandMore>
        }
      />
      {mandates.isPending ? <BandPending>{t`Aici apar mandatele de primar, de consilier local și de consilier județean, pe partide.`}</BandPending> : null}
      {mandates.isError ? <p className={FAILED}>{t`Nu am putut citi mandatele. Reîncearcă peste câteva secunde.`}</p> : null}
      {data ? (
        <div className="mt-10 space-y-10">
          <div className="grid grid-cols-1 gap-10 lg:grid-cols-2">
            {data.mayors ? <StackBar rows={data.mayors} label={t`Primari`} /> : null}
            {data.councillors ? <StackBar rows={data.councillors} label={t`Consilieri locali`} /> : null}
          </div>
          <div>
            <h3 className="mb-4 text-sm font-medium">{t`Consilieri județeni`}</h3>
            <PhasePair first={data.countyCouncil.first} second={data.countyCouncil.second} />
          </div>
        </div>
      ) : null}
    </HomeBand>
  )
}

const ROUND_DAYS = [
  { key: 'p2025a', round: 1 },
  { key: 'p2025b', round: 2 },
] as const

function Round({ round, number, dayKey }: { readonly round: PresidentRound | null; readonly number: number; readonly dayKey: string }) {
  const format = useAnalyticsFormat()
  const turnout = useTurnoutDays().data?.find((day) => day.key === dayKey)
  const date = new Intl.DateTimeFormat(format.locale, { day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(`${dayDate(dayKey)}T00:00:00Z`))
  const millions = new Intl.NumberFormat(format.locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 })
  const figure = turnout?.rate != null ? t`prezență ${format.pct(turnout.rate)}` : turnout?.voted != null ? t`${millions.format(turnout.voted / 1_000_000)} mil. au votat` : null
  const title = t`Turul ${number} · ${date}`
  return (
    <section aria-label={title}>
      <div className="mb-4 flex items-baseline justify-between gap-4 text-sm">
        <h3 className="font-medium">{title}</h3>
        {figure ? <span className="text-muted-foreground">{figure}</span> : null}
      </div>
      {round ? (
        <ShareBars
          rows={round.candidates.slice(0, round.candidates.length > 2 ? 5 : 2).map((candidate, index) => ({ key: `${index}`, name: candidate.label, line: candidate.line, share: candidate.share }))}
          pct={(share) => format.pct(share)}
          wide
        />
      ) : (
        <p className="text-sm text-muted-foreground">{t`Rezultatul turului nu e în date.`}</p>
      )}
    </section>
  )
}

/**
 * The president elected in 2025, round by round, the names as on the ballot (owner, 28 November 2026: the one
 * band with names). Read in the browser when the band comes near: the names never reach the page's HTML.
 */
export function PresidentBand({ events }: { readonly events: readonly ElectionEvent[] }) {
  const { ref, inView } = useInView({ rootMargin: NEAR, triggerOnce: true })
  const president = usePresident2025(inView)
  const annulled = events.find((event) => event.family === 'presidential' && isAnnulledEvent(event))
  return (
    <HomeBand id="presedinte" labelledBy="alegeri-presedinte-titlu">
      <div ref={ref}>
        <HubSectionHead
          titleId="alegeri-presedinte-titlu"
          title={t`Președintele, 2025`}
          lede={annulled ? t`Alegerile din ${annulled.year} au fost anulate și reluate în 2025. Rezultatele publicate păstrează mențiunea.` : t`Rezultatele pe tururi de scrutin.`}
          aside={
            <BandMore
              link={(className, children) => (
                <Link to="/alegeri/$electionKey" params={{ electionKey: 'ro:presidential:2025' }} search={EVENT_SEARCH} className={className}>
                  {children}
                </Link>
              )}
            >
              {t`Pagina alegerii`}
            </BandMore>
          }
        />
        {president.isError ? <p className={FAILED}>{t`Nu am putut citi rezultatele. Reîncearcă peste câteva secunde.`}</p> : null}
        {president.data ? (
          <div className="mt-10 grid grid-cols-1 gap-10 lg:grid-cols-2" data-testid="alegeri-presedinte">
            {ROUND_DAYS.map((day, index) => (
              <Round key={day.key} round={president.data.rounds[index] ?? null} number={day.round} dayKey={day.key} />
            ))}
          </div>
        ) : president.isError ? null : (
          <BandPending>{t`Aici apar cele două tururi, cu candidații și ponderile lor.`}</BandPending>
        )}
      </div>
    </HomeBand>
  )
}
