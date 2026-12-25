// The vote image's data adapter: what the vote's page shows of one final vote on one bill. No group, no member and no
// initiator. The count says what the hall did, and only sometimes what it decided (see `getFinalBillVoteVerdict`): where the chamber's
// record of the bill says another thing, or says nothing and the count alone cannot, the section's card is given.
import type { ShareImageLocale } from '../types'
import { fetchParliamentVoteShare } from '@/features/parliament/api/parliament-share-api'
import type { BillShareStep, ParliamentVoteShare } from '@/features/parliament/api/graphql/parliament-share-queries'
import { getFinalBillVoteVerdict } from '@/features/parliament/api/graphql/parliament-mappers'
import { adoptionRecordOf, decisionsOf, finalVoteOn, isRecordedAsAdopted, printsAnother, type FinalMotion } from '@/features/parliament/lib/final-vote-record'
import type { VoteShareModel } from '../templates/vote'
import { stanceOf, titleStance, type Stance } from '@/features/parliament/lib/ordinance-stance'
import { adoptedTitle, printedTitles, wasReported } from './bill-steps'
import { billSubjects, saysTitle, subjectsAsAdopted } from './bill-subject'

type Chamber = 'camera' | 'senat'
const CHAMBERS: Readonly<Record<string, Chamber>> = { camera_deputatilor: 'camera', senat: 'senat' }
const SOURCE = { camera: 'cdep.ro', senat: 'senat.ro' } as const

const TEXT = {
  ro: {
    who: (chamber: Chamber, day: string) => `Vot final în ${chamber === 'camera' ? 'Camera Deputaților' : 'Senat'}, ${day}`,
    adopted: 'Adoptat',
    rejected: 'Respins',
    for: { final_adoption: 'pentru', final_rejection: 'pentru respingere' },
    against: 'împotrivă',
    abstained: (count: number) => (count === 1 ? 'abținere' : 'abțineri'),
    absent: 'fără vot',
  },
  en: {
    who: (chamber: Chamber, day: string) => `Final vote, ${chamber === 'camera' ? 'Chamber of Deputies' : 'Senate'}, ${day}`,
    adopted: 'Adopted',
    rejected: 'Rejected',
    for: { final_adoption: 'for', final_rejection: 'for rejecting it' },
    against: 'against',
    abstained: () => 'abstained',
    absent: 'not voted',
  },
} as const

/** The seats of each chamber since the day its legislature began, the latest first. */
const SEATS = [
  { from: '2024-12-20', camera: 331, senat: 134 },
  { from: '2020-12-21', camera: 330, senat: 136 },
  { from: '2016-12-21', camera: 329, senat: 136 },
  { from: '2012-12-19', camera: 412, senat: 176 },
  { from: '2008-12-15', camera: 334, senat: 137 },
  { from: '2004-12-13', camera: 332, senat: 137 },
] as const

const dayOf = (day: string, locale: ShareImageLocale, month: 'long' | 'short') =>
  new Intl.DateTimeFormat(locale === 'en' ? 'en-GB' : 'ro-RO', { day: 'numeric', month, year: 'numeric', timeZone: 'UTC' }).format(new Date(`${day}T00:00:00Z`))

/**
 * What was voted on. A vote to adopt a bill on an ordinance was on the text as it stood that day, which approves the ordinance or rejects it: only
 * the record says which, or where nothing before the vote rejects it the Chamber's committees (`wasReported`). None when neither does.
 */
function subjectsOf({ title, motion }: { readonly title: string; readonly motion: FinalMotion }, own: readonly BillShareStep[], reported: (title: Stance) => boolean): readonly string[] {
  const titled = titleStance(title)
  // What was adopted may have been filed under another title.
  if (!titled) return subjectsAsAdopted(title, adoptedTitle(own.filter(({ stepKind }) => stepKind === 'adopted')))
  const said = stanceOf(own)
  const known = said === 'approves' || said === 'rejects' ? said : said === null && own.length > 0 && reported(titled) ? 'approves' : null
  const stance: Stance | null = motion === 'final_adoption' ? known : known === null || known === titled ? titled : null
  return stance ? billSubjects(title, stance) : []
}

/** The vote card's model: what was voted on, by whom and when, and the count. Null (the section's card) where the count alone would mislead. */
export function voteShareModel({ vote, locale }: { readonly vote: ParliamentVoteShare; readonly locale: ShareImageLocale }): VoteShareModel | null {
  const chamber = CHAMBERS[vote.chamber ?? '']
  const day = vote.voteDate?.match(/^\d{4}-\d{2}-\d{2}/u)?.[0]
  const { pentru, impotriva } = vote.tally
  const on = finalVoteOn(vote)
  if (!chamber || !day || !on || pentru == null || impotriva == null || pentru === impotriva) return null
  const carried = pentru > impotriva
  const decided = carried === (on.motion === 'final_adoption') ? 'adopted' : 'rejected'
  const own = decisionsOf(vote)
  const recorded = new Set(own.map(({ stepKind }) => stepKind))
  if (recorded.size > 0 ? recorded.size > 1 || !recorded.has(decided) : carried) {
    // Without a record a count proves nothing below half of all seats, which many laws need, and nothing of a change of the Constitution.
    const seats = SEATS.find(({ from }) => day >= from)?.[chamber]
    if (recorded.size > 0 || !seats || pentru * 2 <= seats) return null
  }
  if (own.length === 0 && on.isConstitutional) return null
  if (printsAnother(own, pentru, impotriva)) return null
  const steps = (vote.voteLinks ?? []).flatMap(({ bill }) => bill?.events ?? []).filter(({ eventDate }) => eventDate && eventDate <= day)
  const before = stanceOf(steps)
  const subjects = subjectsOf(on, own, (titled) => chamber === 'camera' && titled === 'approves' && before !== 'rejects' && before !== 'unclear' && wasReported(steps, day))
  if (subjects.length === 0) return null
  const text = TEXT[locale]
  // „Respingerea OUG 25/2017” over a large „Adoptat” is right, and read at a glance as the opposite: the count alone.
  // The count alone, too, where the record prints another title of the adopted text than the card shows. Of an ordinance `subjectsOf` knows the text.
  const printed = titleStance(on.title) ? [] : printedTitles(own)
  const isAdopted = isRecordedAsAdopted(vote) && !subjects[0]!.startsWith('Respingerea') && (printed.length === 0 || printed.some(({ title }) => saysTitle(subjects[0]!, title)))
  const verdict = getFinalBillVoteVerdict({ linkRole: on.motion, outcome: vote.outcome === 'adoptat' || vote.outcome === 'respins' ? vote.outcome : 'necunoscut', voteSubject: vote.voteSubject ?? undefined })
  const outcome = verdict === 'respins' ? text.rejected : isAdopted ? text.adopted : null
  // The count is the voting chamber's own; what it decided may stand only in the other's record.
  const recordedOn = outcome === text.adopted ? adoptionRecordOf(vote) : null
  const [abstained, absent] = [vote.tally.abtinere ?? 0, vote.tally.nuAVotat ?? 0]
  return {
    source: SOURCE[chamber],
    ...(recordedOn && recordedOn !== SOURCE[chamber] ? { otherSource: recordedOn } : {}),
    who: text.who(chamber, dayOf(day, locale, 'long')),
    shortWho: text.who(chamber, dayOf(day, locale, 'short')),
    subjects,
    outcome,
    parts: [
      { id: 'for', count: pentru, label: text.for[on.motion] },
      ...(abstained > 0 ? [{ id: 'abstained' as const, count: abstained, label: text.abstained(abstained) }] : []),
      ...(absent > 0 ? [{ id: 'absent' as const, count: absent, label: text.absent }] : []),
      { id: 'against', count: impotriva, label: text.against },
    ],
  }
}

export async function loadVoteShare({ params, locale, signal }: {
  readonly params: { readonly chamber: Chamber; readonly voteId: string }
  readonly locale: ShareImageLocale
  readonly signal: AbortSignal
}): Promise<VoteShareModel | null> {
  const vote = await fetchParliamentVoteShare(params.voteId, signal)
  // The page of a chamber shows that chamber's votes only.
  return vote && CHAMBERS[vote.chamber ?? ''] === params.chamber ? voteShareModel({ vote, locale }) : null
}
