import { t } from "@lingui/core/macro";
import { ExternalLink } from "lucide-react";
import type { ParliamentMember } from "@/schemas/parliament";
import { formatMemberName, formatVoteDayLong } from "../lib/formatting";
import { useParliamentMemberProfile } from "../hooks/use-parliament-data";
import { useParliamentLocale } from "../hooks/use-parliament-locale";
import { memberDetailNoticeClassName } from "../lib/member-detail-theme";
import { MemberProfileActivityRow } from "./member-profile-activity-row";
import { MemberProfileSectionHeader } from "./member-profile-section-header";
import { MemberTabPending } from "./member-tab-pending";
import { ParliamentInlineLoadError } from "./parliament-load-error-page";

type Props = {
  readonly member: ParliamentMember;
};

/** Registered interests tab */
export function MemberIntereseTab({ member }: Props) {
  const { data, isPending, isError, refetch } = useParliamentMemberProfile(
    member.memberId,
  );
  const memberName = formatMemberName(member.firstName, member.lastName);
  const locale = useParliamentLocale();
  const title = t`Declarații de interese`;
  const intro = t`Declarațiile de interese publicate de ${memberName}, conform procedurilor camerei.`;

  if (isPending) {
    return (
      <MemberProfileSectionHeader
        title={title}
        intro={intro}
      >
        <MemberTabPending />
      </MemberProfileSectionHeader>
    );
  }

  if (isError) {
    return (
      <MemberProfileSectionHeader
        title={title}
        intro={intro}
      >
        <ParliamentInlineLoadError
          title={t`Declarațiile nu au putut fi încărcate`}
          description={t`O eroare de citire nu înseamnă că nu există declarații publicate.`}
          onRetry={() => void refetch()}
        />
      </MemberProfileSectionHeader>
    );
  }

  const declarations = data?.interestDeclarations ?? [];

  return (
    <MemberProfileSectionHeader
      title={title}
      intro={intro}
    >
      <aside className={memberDetailNoticeClassName}>
        <p>
          {t`Declarațiile includ funcții, activități profesionale și alte situații relevante pentru transparența mandatului parlamentar.`}
        </p>
        <p className="mt-2">
          {t`Aici apar declarațiile publicate până la 12 iunie 2025; de atunci, Camera Deputaților și Senatul nu mai sunt obligate să le publice pe site-urile lor.`}
        </p>
      </aside>

      <div className="space-y-4">
        {declarations.length > 0 ? (
          declarations.map((entry) => {
            const registered = entry.registeredAt ? formatVoteDayLong(entry.registeredAt, locale) : undefined;
            return (
            <div key={entry.declarationId} className="space-y-2">
              <MemberProfileActivityRow
                title={entry.category}
                meta={[
                  registered ? t`Înregistrată ${registered}` : undefined,
                  entry.description,
                ]
                  .filter(Boolean)
                  .join(" · ")}
                {...(entry.fileUrl
                  ? {
                      trailing: (
                        <a
                          href={entry.fileUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 whitespace-nowrap text-sm font-semibold text-parliament-link underline underline-offset-2 hover:text-parliament-link/80"
                        >
                          {t`Deschide declarația`}
                          <ExternalLink
                            className="h-3.5 w-3.5 shrink-0"
                            aria-hidden
                          />
                        </a>
                      ),
                    }
                  : {})}
              />
            </div>
            );
          })
        ) : (
          <p className="text-base leading-7 text-parliament-muted">
            {t`Nu am găsit declarații ale acestui parlamentar în datele noastre.`}
          </p>
        )}
      </div>
    </MemberProfileSectionHeader>
  );
}
