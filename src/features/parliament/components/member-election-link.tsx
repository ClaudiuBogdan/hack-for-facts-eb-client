import { Link } from '@tanstack/react-router'
import { t } from '@lingui/core/macro'
import type { ParliamentMember } from '@/schemas/parliament'
import { useParliamentLocale } from '../hooks/use-parliament-locale'
import { getChamberLabel } from '../lib/formatting'
import { memberElection, type MemberElection } from '../lib/member-election'
import { parliamentSiteKeys } from '../lib/parliament-list-address'
import { longDay } from '../lib/stenograme-dates'

const LINK_CLASS = 'font-semibold text-parliament-link underline underline-offset-4 hover:text-parliament-fg'

function placeOf(election: Extract<MemberElection, { readonly contestKey: string }>): string {
  if (election.kind === 'county') {
    const { county } = election
    return t`județul ${county}`
  }
  return election.kind === 'bucharest' ? t`București` : t`diaspora`
}

/**
 * The results of the election a member's mandate comes from, on this site's election pages: their county and chamber
 * where there is one, else the whole election. The words name what the page shows, never the member's own votes.
 */
export function MemberElectionLink({ member }: { readonly member: ParliamentMember }) {
  const locale = useParliamentLocale()
  const election = memberElection(member)
  if (!election) return null
  if ('eventKey' in election) {
    const year = String(election.year)
    return (
      <Link to="/alegeri/$electionKey" params={{ electionKey: election.eventKey }} search={parliamentSiteKeys as never} className={LINK_CLASS}>
        {election.kind === 'partial-election' ? t`Alegerile parlamentare parțiale din ${year}` : t`Alegerile parlamentare din ${year}`}
      </Link>
    )
  }
  const day = longDay(election.day, locale)
  const chamber = getChamberLabel(member.chamber)
  const place = election.kind === 'minorities' ? '' : placeOf(election)
  return (
    <Link to="/alegeri/contest/$contestKey" params={{ contestKey: election.contestKey }} search={parliamentSiteKeys as never} className={LINK_CLASS}>
      {election.kind === 'minorities' ? t`Mandatele minorităților naționale la alegerile din ${day}` : t`Rezultatele alegerilor din ${day}: ${chamber}, ${place}`}
    </Link>
  )
}
