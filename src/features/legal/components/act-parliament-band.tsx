import { useLingui } from '@lingui/react'
import { plural, t } from '@lingui/core/macro'
import { Link } from '@tanstack/react-router'
import { getVoteChamberLabel, toVoteDetailChamberParam } from '@/features/parliament/lib/formatting'
import type { LegalActFinalVote } from '@/schemas/legal-act-parliament'
import { useLegalActParliament } from '../hooks/use-legal-act-parliament'
import { formatLegalDate, formatLegalNumber } from '../lib/legal-format'
import { ActAccordionItem } from './act-accordion'
import { ACT_LINK, ACT_RECORD_LINE } from './reader/act-page-grid'
import { keepLanguage } from '@/lib/keep-language'

/**
 * The law's way through Parliament: the bill it came from and its final votes, each linked to its own page (owner,
 * 22 December 2026, chosen from a picture of two: with a bar for each vote). It stands before the publication, in the
 * order things happened.
 *
 * Nothing until there is a bill, and nothing when the read fails: the row claims nothing by its absence. Two things it
 * never says: that a vote passed or failed the bill (the counts do not tell: an organic law needs more than a simple
 * majority), and that a vote it does not have did not take place.
 */
export function ActParliamentBand({ actId }: { readonly actId: string }) {
  const { i18n } = useLingui()
  const { data } = useLegalActParliament(actId)
  if (!data) return null
  const { bills, votes } = data
  const billCount = plural(bills.length, { one: '# proiect', few: '# proiecte', other: '# de proiecte' })

  return (
    <ActAccordionItem
      id="act-parliament-heading"
      title={t`Parcursul în Parlament`}
      meta={votes.length === 0 ? billCount : `${billCount}, ${plural(votes.length, { one: '# vot final', few: '# voturi finale', other: '# de voturi finale' })}`}
      description={bills.length >= 2 ? t`Proiectele legate de această lege și voturile finale găsite pentru ele.` : t`Proiectul din care a venit legea și voturile finale găsite pentru el.`}
      footnote={t`Voturile nu sunt complete: lipsesc înainte de 2006 și pentru o parte din legile mai noi. Un vot care nu apare aici poate totuși să fi avut loc.`}
      defaultOpen
    >
      {bills.length >= 2 ? (
        <p className="pb-2 text-muted-foreground">
          {plural(bills.length, { one: 'Site-urile Camerelor leagă # proiect de această lege.', few: 'Site-urile Camerelor leagă # proiecte de această lege.', other: 'Site-urile Camerelor leagă # de proiecte de această lege.' })}
        </p>
      ) : null}
      <ul className="divide-y">
        {bills.map((bill) => (
          <li key={bill.billKey} className={ACT_RECORD_LINE}>
            <span className="text-muted-foreground">{t({ context: 'legal act', message: 'Proiect de lege' })}</span>
            <span className="min-w-0">
              <Link to="/parlament/proiecte/$billId" params={{ billId: bill.billKey }} search={keepLanguage as never} className={ACT_LINK}>
                {bill.title}
              </Link>
              {bill.numbers.length > 0 ? <span className="mt-0.5 block tabular-nums text-muted-foreground">{bill.numbers.join(', ')}</span> : null}
            </span>
          </li>
        ))}
        {votes.map((vote, index) => (
          <li key={vote.voteKey} className={ACT_RECORD_LINE}>
            {/* The cell stays when there is no date, so the vote keeps its column. */}
            <span id={`act-parliament-vote-${index}`} className="tabular-nums text-muted-foreground">{vote.date === null ? null : formatLegalDate(vote.date, i18n.locale)}</span>
            <span className="min-w-0">
              <Link to="/parlament/voturi/$chamber/$voteId" params={{ chamber: toVoteDetailChamberParam(vote.chamber), voteId: vote.voteKey }} search={keepLanguage as never} aria-describedby={`act-parliament-vote-${index}`} className={ACT_LINK}>
                {vote.motion === 'rejection' ? t`Vot final pentru respingere, ${getVoteChamberLabel(vote.chamber)}` : t`Vot final, ${getVoteChamberLabel(vote.chamber)}`}
              </Link>
              <VoteFigures vote={vote} locale={i18n.locale} />
            </span>
          </li>
        ))}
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

/** The counts as a bar, in the voting colours of the Parliament pages, and in words. The words say all of it, so the bar is for the eye only. */
function VoteFigures({ vote, locale }: { readonly vote: LegalActFinalVote; readonly locale: string }) {
  if (vote.tally === null) return <span className="mt-0.5 block text-muted-foreground">{t`Cifrele votului nu sunt publicate.`}</span>
  // Named as the votes register names them: the same words, translated once.
  const { for: inFavour, against, abstained: abtinere, notVoted: nuAVotat } = vote.tally
  const parts = [
    { key: 'for', value: inFavour, tone: 'bg-parliament-commons' },
    { key: 'against', value: against, tone: 'bg-parliament-senate' },
    { key: 'abstained', value: abtinere, tone: 'bg-parliament-abstain' },
    { key: 'not-voted', value: nuAVotat, tone: 'bg-muted-foreground/30' },
  ].filter((part) => part.value > 0)
  const words = [
    t`${formatLegalNumber(inFavour, locale)} pentru, ${formatLegalNumber(against, locale)} împotrivă`,
    ...(abtinere > 0 ? [plural(abtinere, { one: '# abținere', few: '# abțineri', other: '# de abțineri' })] : []),
    ...(nuAVotat > 0 ? [plural(nuAVotat, { one: '# nu a votat', few: '# nu au votat', other: '# nu au votat' })] : []),
  ].join(', ')

  return (
    <>
      {/* Green and red are for and against the bill: a vote to reject it would read the other way round, and one whose
          question is not clear could, so neither has a bar. */}
      {vote.motion === 'adoption' ? (
        <span aria-hidden data-vote-bar className="mb-0.5 mt-1.5 flex h-1.5 w-full max-w-72 gap-px overflow-hidden rounded-full print:hidden">
          {parts.map((part) => (
            <span key={part.key} className={part.tone} style={{ flexGrow: part.value }} />
          ))}
        </span>
      ) : null}
      <span className="block tabular-nums text-muted-foreground">{words}</span>
      {vote.motion === 'rejection' ? <span className="block text-muted-foreground">{t`„Pentru” a însemnat aici pentru respingerea proiectului.`}</span> : null}
    </>
  )
}
