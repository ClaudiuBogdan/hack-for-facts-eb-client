// The vote image's data adapter: what the vote's page shows of one final vote on one bill. No group, no member and no
// initiator. The count says what the hall did, and only sometimes what it decided (see `getFinalBillVoteVerdict`): where the chamber's
// record of the bill says another thing, or says nothing and the count alone cannot, the section's card is given.
import type { ShareImageLocale } from '../types'
import { fetchParliamentVoteShare } from '@/features/parliament/api/parliament-share-api'
import type { BillShareStep, ParliamentVoteShare } from '@/features/parliament/api/graphql/parliament-share-queries'
import { getFinalBillVoteVerdict, isFinalBillVote } from '@/features/parliament/api/graphql/parliament-mappers'
import { roleContradictsSubject } from '@/features/parliament/components/bill-vote-role-badge'
import type { VoteShareModel } from '../templates/vote'
import { foldText } from '@/features/parliament/lib/text-fold'
import { adoptedTitle, stanceOf, titleStance, wasReported, type Stance } from './bill-steps'
import { billSubjects, subjectsAsAdopted } from './bill-subject'

type Chamber = 'camera' | 'senat'
const CHAMBERS: Readonly<Record<string, Chamber>> = { camera_deputatilor: 'camera', senat: 'senat' }
const STEP_CHAMBERS: Readonly<Record<string, Chamber>> = { CD: 'camera', SE: 'senat' }
const SOURCE = { camera: 'cdep.ro', senat: 'senat.ro' } as const

const TEXT = {
  ro: {
    who: (chamber: Chamber, day: string) => `Vot final în ${chamber === 'camera' ? 'Camera Deputaților' : 'Senat'}, ${day}`,
    rejected: 'Respins',
    for: { final_adoption: 'pentru', final_rejection: 'pentru respingere' },
    against: 'împotrivă',
    abstained: (count: number) => (count === 1 ? 'abținere' : 'abțineri'),
    absent: 'fără vot',
  },
  en: {
    who: (chamber: Chamber, day: string) => `Final vote, ${chamber === 'camera' ? 'Chamber of Deputies' : 'Senate'}, ${day}`,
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

/** The decisions the bill's own record holds of this vote: the steps that name it, or that stand on its day in its chamber or in no named one. */
function ownDecisions(vote: ParliamentVoteShare, chamber: Chamber) {
  const steps = (vote.voteLinks ?? []).flatMap(({ bill }) => bill?.events ?? []).filter(({ stepKind }) => stepKind === 'adopted' || stepKind === 'rejected')
  const own = steps.filter(({ eventDate, chamberCode, voteIdv, links }) =>
    links?.some(({ targetKey }) => targetKey === vote.voteKey) || (voteIdv != null && `cdep:${voteIdv}` === vote.voteKey) || (eventDate === vote.voteDate && STEP_CHAMBERS[chamberCode ?? ''] === chamber))
  return own.length > 0 ? [...own, ...steps.filter(({ eventDate, chamberCode }) => eventDate === vote.voteDate && !chamberCode)] : []
}

/** „pentru=277, contra=2" as the chambers print a count into a step. */
const PRINTED = /pentru\)?\s*:?\s*(?:pentru)?=\s*(\d+)[,;\s]*(?:si\s*)?contra\s*=\s*(\d+)/gu
/** Whether the record prints a count for this vote, and none of the printed ones is the one served. */
function printsAnother(steps: readonly BillShareStep[], pro: number, against: number): boolean {
  const printed = steps.flatMap(({ description }) => [...foldText(description ?? '').matchAll(PRINTED)].map(([, a, b]) => `${a} ${b}`))
  return printed.length > 0 && !printed.includes(`${pro} ${against}`)
}

type Motion = 'final_adoption' | 'final_rejection'

/** The one bill the vote closes a chamber's work on, and what was put to the vote; null for any other vote. Its two chambers' records are one bill. */
function finalVoteOn(vote: ParliamentVoteShare): { readonly title: string; readonly motion: Motion; readonly isConstitutional: boolean } | null {
  const links = vote.voteLinks ?? []
  const linkRole = links[0]?.role ?? undefined
  if (!linkRole || !isFinalBillVote({ linkRole }) || links.some(({ role, resolutionStatus }) => role !== linkRole || resolutionStatus !== 'linked')) return null
  if (roleContradictsSubject(linkRole, vote.voteSubject ?? undefined)) return null
  const keys = links.map(({ billKey }) => billKey)
  const dossier = links[0]?.bill?.dossierBillKeys ?? []
  if (keys.some((key) => !key || (keys.length > 1 && !dossier.includes(key)))) return null
  const title = (links.find(({ billKey, bill }) => bill?.title && (bill.canonicalBillKey ?? billKey) === billKey) ?? links[0])?.bill?.title?.trim()
  const isConstitutional = links.some(({ bill }) => bill?.lawCharacter === 'constitutional') || /revizuirea? (?:a )?constitutiei/u.test(foldText(title ?? ''))
  return title ? { title, motion: linkRole as Motion, isConstitutional } : null
}

const dayOf = (day: string, locale: ShareImageLocale, month: 'long' | 'short') =>
  new Intl.DateTimeFormat(locale === 'en' ? 'en-GB' : 'ro-RO', { day: 'numeric', month, year: 'numeric', timeZone: 'UTC' }).format(new Date(`${day}T00:00:00Z`))

/**
 * What was voted on. A vote to adopt a bill on an ordinance was on the text as it stood that day, which approves the ordinance or rejects it: only
 * the record says which, or where nothing before the vote rejects it the Chamber's committees (`wasReported`). None when neither does.
 */
function subjectsOf({ title, motion }: { readonly title: string; readonly motion: Motion }, own: readonly BillShareStep[], reported: (title: Stance) => boolean): readonly string[] {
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
  const own = ownDecisions(vote, chamber)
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
  const verdict = getFinalBillVoteVerdict({ linkRole: on.motion, outcome: vote.outcome === 'adoptat' || vote.outcome === 'respins' ? vote.outcome : 'necunoscut', voteSubject: vote.voteSubject ?? undefined })
  const [abstained, absent] = [vote.tally.abtinere ?? 0, vote.tally.nuAVotat ?? 0]
  return {
    source: SOURCE[chamber],
    who: text.who(chamber, dayOf(day, locale, 'long')),
    shortWho: text.who(chamber, dayOf(day, locale, 'short')),
    subjects,
    outcome: verdict === 'respins' ? text.rejected : null,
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
