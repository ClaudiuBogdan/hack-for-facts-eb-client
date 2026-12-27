import type { ParliamentVoteShare } from '../api/graphql/parliament-share-queries'
import { isFinalBillVote } from '../api/graphql/parliament-mappers'
import { stanceOf, titleStance } from './ordinance-stance'
import { foldText } from './text-fold'

/**
 * What the chambers' own record of a bill says of one final vote on it. The count alone proves a defeat, never an adoption
 * (`getFinalBillVoteVerdict`): that is said only where the record says it too, by one rule for the vote's page and its share card.
 */
export type VoteRecord = Pick<ParliamentVoteShare, 'voteKey' | 'chamber' | 'voteDate' | 'voteSubject' | 'voteLinks'> & { readonly tally: Pick<ParliamentVoteShare['tally'], 'pentru' | 'impotriva'> }
type VoteStep = NonNullable<NonNullable<NonNullable<VoteRecord['voteLinks']>[number]['bill']>['events']>[number]
const STEP_CHAMBERS: Readonly<Record<string, string>> = { CD: 'camera_deputatilor', SE: 'senat' }

const stepsOf = ({ voteLinks }: VoteRecord) =>
  (voteLinks ?? []).flatMap(({ bill }) => bill?.events ?? []).filter(({ stepKind }) => stepKind === 'adopted' || stepKind === 'rejected')

/** The deciding steps that name this vote, by its link, its number, or its day and chamber. */
const ownStepsOf = (vote: VoteRecord) =>
  stepsOf(vote).filter(({ eventDate, chamberCode, voteIdv, links }) =>
    links?.some(({ targetKey }) => targetKey === vote.voteKey) || (voteIdv != null && `cdep:${voteIdv}` === vote.voteKey) || (eventDate === vote.voteDate && STEP_CHAMBERS[chamberCode ?? ''] === vote.chamber))

/** The decisions the bill's own record holds of this vote: the steps that name it, or that stand on its day in its chamber or in no named one. */
export function decisionsOf(vote: VoteRecord): readonly VoteStep[] {
  const own = ownStepsOf(vote)
  return own.length > 0 ? [...own, ...stepsOf(vote).filter(({ eventDate, chamberCode }) => eventDate === vote.voteDate && !chamberCode)] : []
}

/** „pentru=277, contra=2" as the chambers print a count into a step. */
const PRINTED = /pentru\)?\s*:?\s*(?:pentru)?=\s*(\d+)[,;\s]*(?:si\s*)?contra\s*=\s*(\d+)/gu
/** Whether the record prints a count for this vote, and none of the printed ones is the one served. */
export function printsAnother(steps: readonly Pick<VoteStep, 'description'>[], pro: number, against: number): boolean {
  const printed = steps.flatMap(({ description }) => [...foldText(description ?? '').matchAll(PRINTED)].map(([, a, b]) => `${a} ${b}`))
  return printed.length > 0 && !printed.includes(`${pro} ${against}`)
}

export type FinalMotion = 'final_adoption' | 'final_rejection'

/** The one bill the vote closes a chamber's work on, and what was put to the vote; null for any other vote. Its two chambers' records are one bill. */
export function finalVoteOn(vote: VoteRecord): { readonly title: string; readonly motion: FinalMotion; readonly isConstitutional: boolean } | null {
  const links = vote.voteLinks ?? []
  const linkRole = links[0]?.role ?? undefined
  if (!linkRole || !isFinalBillVote({ linkRole }) || links.some(({ role, resolutionStatus }) => role !== linkRole || resolutionStatus !== 'linked')) return null
  if (roleContradictsSubject(linkRole, vote.voteSubject ?? undefined)) return null
  const keys = links.map(({ billKey }) => billKey)
  const dossier = links[0]?.bill?.dossierBillKeys ?? []
  if (keys.some((key) => !key || (keys.length > 1 && !dossier.includes(key)))) return null
  const title = (links.find(({ billKey, bill }) => bill?.title && (bill.canonicalBillKey ?? billKey) === billKey) ?? links[0])?.bill?.title?.trim()
  const isConstitutional = links.some(({ bill }) => bill?.lawCharacter === 'constitutional') || /revizuirea? (?:a )?constitutiei/u.test(foldText(title ?? ''))
  return title ? { title, motion: linkRole as FinalMotion, isConstitutional } : null
}

/**
 * Whether the chamber's own record says that this vote adopted the bill, and the count agrees. A rejection that passed is no adoption. A bill on
 * an ordinance may have been adopted as the opposite of its title: then the record must say that the adopted text does what the title says.
 */
export function isRecordedAsAdopted(vote: VoteRecord): boolean {
  const { pentru, impotriva } = vote.tally
  const on = finalVoteOn(vote)
  if (pentru == null || impotriva == null || pentru <= impotriva || on?.motion !== 'final_adoption') return false
  const own = decisionsOf(vote)
  const titled = titleStance(on.title)
  if (titled && stanceOf(own) !== titled) return false
  return own.length > 0 && own.every(({ stepKind }) => stepKind === 'adopted') && !printsAnother(own, pentru, impotriva)
}

type RecordSite = 'cdep.ro' | 'senat.ro'
const SITES: Readonly<Record<string, RecordSite>> = { camera_deputatilor: 'cdep.ro', senat: 'senat.ro' }
const siteOf = ({ sourceBillKey }: VoteStep): RecordSite | null => (sourceBillKey ? (sourceBillKey.startsWith('senat:') ? 'senat.ro' : 'cdep.ro') : null)

/**
 * The site whose record of the bill holds the step by which this vote adopted it: the voting chamber's own, or, where that one is silent, the
 * other's, for a bill has a record in each chamber. Null where the vote is not recorded as adopted, and for a joint sitting.
 */
export function adoptionRecordOf(vote: VoteRecord): RecordSite | null {
  const own = SITES[vote.chamber ?? '']
  if (!own || !isRecordedAsAdopted(vote)) return null
  const sites = ownStepsOf(vote).map(siteOf)
  return sites.includes(own) ? own : (sites.find((site) => site !== null) ?? null)
}

/**
 * Does the edge's role contradict what the division itself says it was?
 *
 * `bill_vote_links.role` is derived, and its derivation has been wrong: on 15
 * live links it read a rejection off a dossier row describing the OTHER
 * chamber's act, while the division's own subject said 'Vot final adoptare'.
 * cdep:18768 carried 184-0 FOR the bill and the role called it a rejection.
 *
 * The upstream derivation is being fixed, but this surface must not depend on
 * that landing first. Where the two disagree the card asserts NEITHER: it keeps
 * the chamber and the subject, which are the chamber's own words, and drops the
 * verdict chip and the ballot-direction note. Silence is the only honest output
 * when the two witnesses contradict each other.
 *
 * Both witnesses are read as MOTIONS, which is the only way the comparison is
 * meaningful: the role names what was put on the floor and so does the subject.
 * Comparing the subject against the composed verdict would fire on every one of
 * the 441 adoption motions that were voted down — where role and subject agree
 * perfectly and it is the tally that turned them into a rejection.
 */
export function roleContradictsSubject(
  linkRole: string | undefined,
  voteSubject: string | undefined,
): boolean {
  if (!isFinalBillVote({ linkRole }) || voteSubject === undefined) return false
  const folded = foldText(voteSubject)
  // Only a subject that states a final motion can contradict; anything else
  // (an amendment, an article, a document version) simply says nothing.
  const saysAdopted = /\badopta/.test(folded) && !/\brespinger|respins/.test(folded)
  const saysRejected = /\brespinger|\brespins/.test(folded)
  return (
    (linkRole === 'final_rejection' && saysAdopted) ||
    (linkRole === 'final_adoption' && saysRejected)
  )
}
