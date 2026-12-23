import { t } from '@lingui/core/macro'
import type { ParliamentMember } from '@/schemas/parliament'
import { holdsMinoritySeat, memberElection } from '../lib/member-election'
import { MemberElectionLink } from './member-election-link'
import { MemberProfileSectionHeader } from './member-profile-section-header'

type Props = {
  readonly member: ParliamentMember
}

/**
 * The elections a mandate comes from. The site has the results by party and by constituency, and no figure for one
 * member: the section says so and leads to them, and never prints a party's votes as the member's own.
 */
export function MemberAlegeriTab({ member }: Props) {
  return (
    <MemberProfileSectionHeader
      title={t`Rezultatul alegerilor`}
      intro={t`Rezultatele de pe site arată voturile pe partide, alianțe și candidați independenți. Nu avem voturile fiecărui parlamentar în parte.`}
    >
      {memberElection(member) ? (
        <div className="border-2 border-parliament-border bg-parliament-card px-5 py-6 text-base leading-7 text-parliament-fg">
          <p>
            <MemberElectionLink member={member} />
          </p>
          {holdsMinoritySeat(member) ? (
            <p className="mt-2 max-w-2xl text-parliament-muted">{t`Deputații minorităților naționale primesc mandatul la nivel național, nu într-un județ.`}</p>
          ) : null}
        </div>
      ) : null}
    </MemberProfileSectionHeader>
  )
}
