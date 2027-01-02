import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { Link } from "@tanstack/react-router";
import type { ParliamentMember } from "@/schemas/parliament";
import { withParliamentSiteKeys } from "../lib/parliament-list-address";
import { getParliamentGroupColorMap } from "../api/parliament-api-sync";
import { PARLIAMENT_GROUP_FALLBACK_COLOR } from "../lib/group-colors";
import {
  formatMemberCareerPeriod,
  formatMemberName,
} from "../lib/formatting";
import { memberGroupSearch } from "../lib/group-roster";
import { holdsMinoritySeat, memberElection } from "../lib/member-election";
import { isUnaffiliatedGroupId } from "../lib/members-list-state";
import { useParliamentLocale } from "../hooks/use-parliament-locale";
import {
  memberDetailNoticeClassName,
  memberDetailSectionIntroClassName,
  memberDetailSectionTitleClassName,
  memberDetailSubsectionIntroClassName,
  memberDetailSubsectionTitleClassName,
} from "../lib/member-detail-theme";
import {
  MemberProfileCareerCard,
  MemberProfileChamberBadge,
  MemberProfilePartyBadge,
} from "./member-profile-card";
import { MemberCommitteesSection } from "./member-committees-section";
import { MemberElectionLink } from "./member-election-link";

type Props = {
  readonly member: ParliamentMember;
};

const groupColors = getParliamentGroupColorMap();

/** Overview tab — UK Parliamentary career layout */
export function MemberOverviewTab({ member }: Props) {
  const locale = useParliamentLocale();
  const memberName = formatMemberName(member.firstName, member.lastName);
  const isFormer = member.isCurrent === false;
  const mandatePeriod = formatMemberCareerPeriod(member, locale);
  const groupColor = groupColors[member.groupId] ?? PARLIAMENT_GROUP_FALLBACK_COLOR;
  const county = member.judetName;
  const minority = holdsMinoritySeat(member);
  // One whole line per chamber and tense: "Fost " + a role is a Romanian construction, not a translatable one.
  const representation =
    member.chamber === "camera"
      ? isFormer
        ? t`Fost deputat ales pentru circumscripția ${county}`
        : t`deputat ales pentru circumscripția ${county}`
      : isFormer
        ? t`Fost senator ales pentru circumscripția ${county}`
        : t`senator ales pentru circumscripția ${county}`;
  const seat = {
    label: t`Reprezentare`,
    footerLeft: mandatePeriod,
    footerRight: <MemberProfileChamberBadge chamber={member.chamber} />,
  };
  const group = {
    label: t`Afiliere la grup parlamentar`,
    footerLeft: mandatePeriod,
    footerRight: <MemberProfileChamberBadge chamber={member.chamber} />,
    leading: (
      <MemberProfilePartyBadge
        shortName={member.groupName.slice(0, 3).toUpperCase()}
        color={groupColor}
      />
    ),
  };

  return (
    <div className="space-y-8">
      <div>
        <h2 className={memberDetailSectionTitleClassName}>
          {t`Carieră parlamentară`}
        </h2>
        <p className={memberDetailSectionIntroClassName}>
          {t`Aflați detalii despre cariera parlamentară a ${memberName}, inclusiv funcții și roluri deținute.`}
        </p>
      </div>

      <aside className={memberDetailNoticeClassName}>
        <p>
          {minority ? <Trans>Componența grupurilor parlamentare se poate modifica între legislaturi.</Trans> : <Trans>
            Circumscripțiile electorale și componența grupurilor parlamentare se
            pot modifica între legislaturi. Pentru context legislativ, consultă{" "}
            <Link
              to="/parlament/grupuri"
              search={withParliamentSiteKeys({ judet: member.judetSlug }) as never}
              className="font-semibold underline underline-offset-4"
            >
              lista membrilor din {county}
            </Link>
            .
          </Trans>}
        </p>
      </aside>

      <section className="space-y-6">
        <div>
          <h3 className={memberDetailSubsectionTitleClassName}>
            {isFormer ? t`Mandat încheiat` : t`Curent`}
          </h3>
          <p className={memberDetailSubsectionIntroClassName}>
            {isFormer
              ? t`Posturi, roluri și afilieri înregistrate pentru acest mandat.`
              : t`Posturi, roluri, afiliere la grup parlamentar și alte informații relevante.`}
          </p>
        </div>

        <div className="space-y-8">
          {minority ? (
            <MemberProfileCareerCard
              {...seat}
              title={t`Minoritățile naționale`}
              subtitle={t`Mandat acordat la nivel național, nu într-un județ`}
            />
          ) : (
            <MemberProfileCareerCard
              {...seat}
              title={county}
              subtitle={representation}
              to="/parlament/grupuri"
              search={{ judet: member.judetSlug }}
            />
          )}

          {/* The unaffiliated members are no group: no membership and no page to go to (owner, 25 Dec 2026). */}
          {isUnaffiliatedGroupId(member.groupId) ? (
            <MemberProfileCareerCard
              {...group}
              title={t`Neafiliat`}
              subtitle={
                isFormer
                  ? t`Nu făcea parte dintr-un grup parlamentar`
                  : t`Nu face parte dintr-un grup parlamentar`
              }
            />
          ) : (
            <MemberProfileCareerCard
              {...group}
              title={member.groupName}
              subtitle={
                member.role ??
                (isFormer
                  ? t`Fost membru al grupului parlamentar`
                  : t`Membru al grupului parlamentar`)
              }
              to="/parlament/grupuri/$groupId"
              params={{ groupId: member.groupId }}
              search={memberGroupSearch(member.memberId)}
            />
          )}
        </div>

        {memberElection(member) ? (
          <p className="text-base leading-7">
            <MemberElectionLink member={member} />
          </p>
        ) : null}
      </section>

      <MemberCommitteesSection member={member} />
    </div>
  );
}
