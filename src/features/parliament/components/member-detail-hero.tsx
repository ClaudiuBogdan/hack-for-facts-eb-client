import { i18n } from "@lingui/core";
import { msg, t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { Link } from "@tanstack/react-router";
import type { ParliamentMember } from "@/schemas/parliament";
import type { SupportedLocale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { withParliamentSiteKeys } from "../lib/parliament-list-address";
import {
  formatMemberName,
  formatVoteDayLong,
  getMemberChamberRoleLabel,
} from "../lib/formatting";
import { useParliamentLocale } from "../hooks/use-parliament-locale";
import { memberGroupSearch } from "../lib/group-roster";
import { holdsMinoritySeat } from "../lib/member-election";
import { isUnaffiliatedGroupId } from "../lib/members-list-state";
import {
  getMemberDetailHeroColor,
  memberDetailPageContainerClassName,
} from "../lib/member-detail-theme";

type Props = {
  readonly member: ParliamentMember;
};

const INITIALS_BG = [
  "var(--parliament-initials-1)",
  "var(--parliament-initials-2)",
  "var(--parliament-initials-3)",
  "var(--parliament-initials-4)",
] as const;

function getMemberInitials(member: ParliamentMember): string {
  return `${member.firstName.charAt(0)}${member.lastName.charAt(0)}`.toUpperCase();
}

function getInitialsBackground(memberId: string): string {
  const index =
    Array.from(memberId).reduce((sum, char) => sum + char.charCodeAt(0), 0) %
    INITIALS_BG.length;
  return INITIALS_BG[index] ?? INITIALS_BG[0];
}

/**
 * A mandate row outlives the seat (SC-1) — a replaced or deceased member keeps
 * every attributed vote, question and initiative. Say so plainly instead of
 * describing a historical mandate in the present tense.
 */
function endedMandateNote(member: ParliamentMember, locale: SupportedLocale): string | null {
  if (member.isCurrent !== false) return null;
  const when = member.mandateEndDate
    ? formatVoteDayLong(member.mandateEndDate, locale)
    : null;
  // The reason is the source's own words: printed as published.
  const why = member.mandateEndReason?.trim();
  if (when && why) return i18n._(msg`Mandat încheiat la ${when} (${why}).`);
  if (when) return i18n._(msg`Mandat încheiat la ${when}.`);
  if (why) return i18n._(msg`Mandat încheiat (${why}).`);
  return i18n._(msg`Mandat încheiat.`);
}

/** Chamber-colored member hero with constituency and group context. */
export function MemberDetailHero({ member }: Props) {
  const locale = useParliamentLocale();
  const memberName = formatMemberName(member.firstName, member.lastName);
  const roleLabel = getMemberChamberRoleLabel(member.chamber);
  const endedNote = endedMandateNote(member, locale);
  const isFormer = endedNote !== null;
  const county = member.judetName;
  const groupName = member.groupName;
  const initials = getMemberInitials(member);

  return (
    <section
      className="py-8 text-white"
      style={{ backgroundColor: getMemberDetailHeroColor(member.chamber) }}
    >
      <div
        className={cn(
          memberDetailPageContainerClassName,
          "grid gap-8 lg:grid-cols-[minmax(0,1fr)_13rem] lg:items-end",
        )}
      >
        <div className="max-w-3xl">
          <p className="text-sm font-bold uppercase tracking-wide text-white/85">
            {member.chamber === "camera"
              ? t`Camera Deputaților`
              : t`Senatul României`}
          </p>
          <h1 tabIndex={-1} className="mt-2 text-3xl font-bold leading-tight sm:text-4xl lg:text-[2.75rem] focus:outline-none">
            {memberName}
          </h1>
          {isFormer ? (
            <p className="mt-3 inline-block border-2 border-white/70 px-3 py-1 text-sm font-bold uppercase tracking-wide text-white">
              {t`Mandat încheiat`}
            </p>
          ) : null}
          <p className="mt-4 text-base leading-7 text-white/90 sm:text-lg">
            {/* Whole sentences, not one assembled from a verb and a noun: each language orders its own. A national
                minority's deputy has no constituency to name. The unaffiliated are not a group: none is named, and
                there is no link to one. */}
            {isUnaffiliatedGroupId(member.groupId) ? (
              holdsMinoritySeat(member) ? (
                isFormer ? (
                  <Trans>{memberName} a fost deputat al minorităților naționale, neafiliat.</Trans>
                ) : (
                  <Trans>{memberName} este deputat al minorităților naționale, neafiliat.</Trans>
                )
              ) : isFormer ? (
                <Trans>
                {memberName} a fost {roleLabel} pentru circumscripția <Link
                  to="/parlament/grupuri"
                  search={withParliamentSiteKeys({ judet: member.judetSlug }) as never}
                  className="font-semibold underline underline-offset-4 hover:text-white"
                >
                  {county}
                </Link>, neafiliat.
                </Trans>
              ) : (
                <Trans>
                {memberName} este {roleLabel} pentru circumscripția <Link
                  to="/parlament/grupuri"
                  search={withParliamentSiteKeys({ judet: member.judetSlug }) as never}
                  className="font-semibold underline underline-offset-4 hover:text-white"
                >
                  {county}
                </Link>, neafiliat.
                </Trans>
              )
            ) : holdsMinoritySeat(member) ? (
              isFormer ? (
                <Trans>
                {memberName} a fost deputat al minorităților naționale, fost membru al grupului <Link
                  to="/parlament/grupuri/$groupId"
                  search={withParliamentSiteKeys(memberGroupSearch(member.memberId)) as never}
                  params={{ groupId: member.groupId }}
                  className="font-semibold underline underline-offset-4 hover:text-white"
                >
                  {groupName}
                </Link>.
                </Trans>
              ) : (
                <Trans>
                {memberName} este deputat al minorităților naționale, membru al grupului <Link
                  to="/parlament/grupuri/$groupId"
                  search={withParliamentSiteKeys(memberGroupSearch(member.memberId)) as never}
                  params={{ groupId: member.groupId }}
                  className="font-semibold underline underline-offset-4 hover:text-white"
                >
                  {groupName}
                </Link>.
                </Trans>
              )
            ) : isFormer ? (
              <Trans>
                {memberName} a fost {roleLabel} pentru circumscripția <Link
                  to="/parlament/grupuri"
                  search={withParliamentSiteKeys({ judet: member.judetSlug }) as never}
                  className="font-semibold underline underline-offset-4 hover:text-white"
                >
                  {county}
                </Link>, fost membru al grupului <Link
                  to="/parlament/grupuri/$groupId"
                  search={withParliamentSiteKeys(memberGroupSearch(member.memberId)) as never}
                  params={{ groupId: member.groupId }}
                  className="font-semibold underline underline-offset-4 hover:text-white"
                >
                  {groupName}
                </Link>.
              </Trans>
            ) : (
              <Trans>
                {memberName} este {roleLabel} pentru circumscripția <Link
                  to="/parlament/grupuri"
                  search={withParliamentSiteKeys({ judet: member.judetSlug }) as never}
                  className="font-semibold underline underline-offset-4 hover:text-white"
                >
                  {county}
                </Link>, membru al grupului <Link
                  to="/parlament/grupuri/$groupId"
                  search={withParliamentSiteKeys(memberGroupSearch(member.memberId)) as never}
                  params={{ groupId: member.groupId }}
                  className="font-semibold underline underline-offset-4 hover:text-white"
                >
                  {groupName}
                </Link>.
              </Trans>
            )}
          </p>
          {endedNote ? (
            <p className="mt-3 text-sm font-semibold text-white/85">
              {endedNote} {t`Voturile, întrebările și inițiativele de mai jos rămân atribuite acestui mandat.`}
            </p>
          ) : null}
          {member.role ? (
            <p className="mt-3 text-sm font-semibold text-white/85">
              {member.role}
            </p>
          ) : null}
        </div>

        <div className="lg:-mb-14 lg:justify-self-end">
          <div className="flex h-36 w-36 items-center justify-center overflow-hidden rounded-full border-4 border-white bg-parliament-card shadow-[0_4px_14px_color-mix(in_srgb,var(--parliament-fg)_20%,transparent)] sm:h-44 sm:w-44 lg:h-52 lg:w-52">
            {member.photoUrl ? (
              <img
                src={member.photoUrl}
                alt={t`Portret ${memberName}`}
                className="h-full w-full object-cover"
              />
            ) : (
              <span
                className="flex h-full w-full items-center justify-center text-4xl font-bold text-parliament-resource sm:text-5xl"
                style={{
                  backgroundColor: getInitialsBackground(member.memberId),
                }}
                aria-label={t`Inițiale ${initials}`}
              >
                {initials}
              </span>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
