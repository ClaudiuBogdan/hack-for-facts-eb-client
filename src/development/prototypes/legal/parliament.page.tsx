import { useQuery } from '@tanstack/react-query'
import { plural, t } from '@lingui/core/macro'
import { useLingui } from '@lingui/react'
import { Link } from '@tanstack/react-router'
import { cn } from '@/lib/utils'
import { ActAccordion, ActAccordionItem } from '@/features/legal/components/act-accordion'
import { ActPublicationBand } from '@/features/legal/components/act-publication-band'
import { ACT_LINK, ACT_RECORD_LINE } from '@/features/legal/components/reader/act-page-grid'
import { useLegalAct } from '@/features/legal/hooks/use-legal-act'
import { formatLegalDate, formatLegalNumber } from '@/features/legal/lib/legal-format'
import { getOutcomeLabel, getVoteChamberLabel } from '@/features/parliament/lib/formatting'
import { billsOf, fetchLineage, votesOf, type LineageVote } from './parliament.api'

type Look = 'text' | 'bars'

/** The laws the owner sees: four final votes, one vote of two, none linked, several bills. */
const ACTS = ['167442', '72159', '73639', '200528'] as const

const chamberOf = (chamber: string) => (chamber === 'senat' ? 'senat' : chamber === 'comun' ? 'comun' : 'camera')

function Figures({ vote }: { readonly vote: LineageVote }) {
  const { i18n } = useLingui()
  if (vote.tally === null) return null
  const n = (value: number | null) => formatLegalNumber(value ?? 0, i18n.locale)
  const absent = vote.tally.nuAVotat ?? 0
  return (
    <span className="tabular-nums text-muted-foreground">
      {t`${n(vote.tally.pentru)} pentru, ${n(vote.tally.impotriva)} împotrivă`}
      {(vote.tally.abtinere ?? 0) > 0 ? `, ${plural(vote.tally.abtinere ?? 0, { one: '# abținere', few: '# abțineri', other: '# de abțineri' })}` : ''}
      {absent > 0 ? `, ${plural(absent, { one: '# prezent fără vot', few: '# prezenți fără vot', other: '# de prezenți fără vot' })}` : ''}
    </span>
  )
}

function Bar({ vote }: { readonly vote: LineageVote }) {
  if (vote.tally === null) return null
  const parts = [
    { key: 'pentru', value: vote.tally.pentru ?? 0, tone: 'bg-status-live-fg' },
    { key: 'impotriva', value: vote.tally.impotriva ?? 0, tone: 'bg-status-blocked-fg' },
    { key: 'rest', value: (vote.tally.abtinere ?? 0) + (vote.tally.nuAVotat ?? 0), tone: 'bg-muted-foreground/40' },
  ].filter((part) => part.value > 0)
  return (
    <span aria-hidden className="mt-1 flex h-1.5 w-full max-w-72 gap-px overflow-hidden rounded-full">
      {parts.map((part) => (
        <span key={part.key} className={part.tone} style={{ flexGrow: part.value }} />
      ))}
    </span>
  )
}

function ParliamentRow({ actId, look }: { readonly actId: string; readonly look: Look }) {
  const { i18n } = useLingui()
  const { data } = useQuery({ queryKey: ['prototype', 'act-parliament', actId], queryFn: ({ signal }) => fetchLineage(actId, signal) })
  if (!data || data.bills.length === 0) return null
  const bills = billsOf(data)
  const votes = votesOf(data)
  const meta = [
    plural(bills.length, { one: '# proiect', few: '# proiecte', other: '# de proiecte' }),
    ...(votes.length > 0 ? [plural(votes.length, { one: '# vot final', few: '# voturi finale', other: '# de voturi finale' })] : []),
  ].join(', ')

  return (
    <ActAccordionItem
      id={`act-parliament-${actId}`}
      title={t`Parcursul în Parlament`}
      meta={meta}
      description={t`Proiectul din care a venit legea și voturile finale găsite pentru el.`}
      footnote={t`Voturile nu sunt complete: lipsesc înainte de 2006 și pentru o parte din legile mai noi. Un vot care nu apare aici poate totuși să fi avut loc.`}
      defaultOpen
    >
      {bills.length >= 3 ? <p className="pb-2 text-muted-foreground">{t`Site-urile Camerelor leagă de această lege ${plural(bills.length, { one: '# proiect', few: '# proiecte', other: '# de proiecte' })}.`}</p> : null}
      <ul className="divide-y">
        {bills.map((bill) => (
          <li key={bill.billKey} className={ACT_RECORD_LINE}>
            <span className="text-muted-foreground">{t`Proiect de lege`}</span>
            <span className="min-w-0">
              <Link to="/parlament/proiecte/$billId" params={{ billId: bill.billKey }} className={cn(ACT_LINK, 'line-clamp-3')}>
                {bill.title}
              </Link>
              <span className="mt-0.5 block tabular-nums text-muted-foreground">{bill.numbers.join(', ')}</span>
            </span>
          </li>
        ))}
        {votes.map((vote) => {
          const chamber = chamberOf(vote.chamber)
          return (
            <li key={vote.voteKey} className={ACT_RECORD_LINE}>
              <span className="tabular-nums text-muted-foreground">{vote.voteDate === null ? null : formatLegalDate(vote.voteDate, i18n.locale)}</span>
              <span className="min-w-0">
                <span className="flex flex-wrap items-baseline gap-x-2">
                  <Link to="/parlament/voturi/$chamber/$voteId" params={{ chamber: chamber === 'senat' ? 'senat' : 'camera', voteId: vote.voteKey }} className={ACT_LINK}>
                    {t`Vot final, ${getVoteChamberLabel(chamber)}`}
                  </Link>
                  {vote.outcome === 'adoptat' && vote.role === 'final_adoption' ? <span>{t`adoptat`}</span> : <span>{getOutcomeLabel(vote.outcome as 'adoptat')}</span>}
                </span>
                {look === 'bars' ? <Bar vote={vote} /> : null}
                <span className="block">
                  <Figures vote={vote} />
                </span>
              </span>
            </li>
          )
        })}
        {votes.length === 0 ? (
          <li className={ACT_RECORD_LINE}>
            <span className="text-muted-foreground">{t`Vot final`}</span>
            <span>{t`Nu avem un vot final legat de această lege.`}</span>
          </li>
        ) : null}
      </ul>
    </ActAccordionItem>
  )
}

function Record({ actId, look }: { readonly actId: string; readonly look: Look }) {
  const { data } = useLegalAct(actId, undefined)
  if (!data) return null
  return (
    <section className="max-w-[42rem]" data-act={actId}>
      <p className="text-sm text-muted-foreground">{data.displayCitation}</p>
      <h2 className="pb-3 text-xl font-semibold tracking-tight">{t`Detalii despre acest act`}</h2>
      <ActAccordion label={t`Detalii despre acest act`}>
        <ParliamentRow actId={actId} look={look} />
        <ActPublicationBand act={data} />
      </ActAccordion>
    </section>
  )
}

const page = (look: Look) =>
  function ParliamentPrototype() {
    return (
      <div className="space-y-16 px-4 py-8 sm:px-6">
        {ACTS.map((actId) => (
          <Record key={actId} actId={actId} look={look} />
        ))}
      </div>
    )
  }

export const ParliamentText = page('text')
export const ParliamentBars = page('bars')
