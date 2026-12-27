import { plural, t } from '@lingui/core/macro'
import type { MemberVoteChoice, ParliamentVoteDetail } from '@/schemas/parliament'

/**
 * What to say of a vote whose list of names does not match the result the chamber published (owner, 25 Dec 2026): the
 * API marks it (`tallyMismatch`), and the page gives both numbers of every position that differs. The list is not
 * always the shorter one, so the sentence names no reason. Undefined for a vote without the mark.
 */
export function voteListMismatchNote({ tallyMismatch, tally, memberVotes }: Pick<ParliamentVoteDetail, 'tallyMismatch' | 'tally' | 'memberVotes'>): string | undefined {
  if (!tallyMismatch) return undefined
  const published: Readonly<Record<MemberVoteChoice, number | undefined>> = { pentru: tally.pentru, impotriva: tally.impotriva, abtinere: tally.abtinere, nu_a_votat: tally.nuAVotat }
  const differences = (['pentru', 'impotriva', 'abtinere', 'nu_a_votat'] as const).flatMap((choice) => {
    const result = published[choice]
    const listed = memberVotes.filter((vote) => vote.choice === choice).length
    if (result === undefined || result === listed) return []
    const inList = listedPhrase(choice, listed)
    return [t`lista are ${inList}, rezultatul publicat are ${result}`]
  })
  if (differences.length === 0) return t`Lista nominală nu se potrivește cu rezultatul publicat al votului.`
  const details = differences.join('; ')
  return t`Lista nominală nu se potrivește cu rezultatul publicat al votului: ${details}.`
}

/** One position with the list's count; each language agrees the noun with it. */
function listedPhrase(choice: MemberVoteChoice, listed: number): string {
  switch (choice) {
    case 'pentru':
      return plural(listed, { one: '# vot pentru', few: '# voturi pentru', other: '# de voturi pentru' })
    case 'impotriva':
      return plural(listed, { one: '# vot împotrivă', few: '# voturi împotrivă', other: '# de voturi împotrivă' })
    case 'abtinere':
      return plural(listed, { one: '# abținere', few: '# abțineri', other: '# de abțineri' })
    case 'nu_a_votat':
      return plural(listed, { one: '# membru fără vot', few: '# membri fără vot', other: '# de membri fără vot' })
  }
}
