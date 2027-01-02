import { i18n, type MessageDescriptor } from "@lingui/core";
import { msg, plural, t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { ExternalLink, Sparkles } from "lucide-react";
import type { MemberQuestionKind, ParliamentMember } from "@/schemas/parliament";
import { formatMemberName, formatVoteDayLong, getRecordTitle } from "../lib/formatting";
import { useParliamentMemberProfile } from "../hooks/use-parliament-data";
import { useParliamentLocale } from "../hooks/use-parliament-locale";
import { memberDetailNoticeClassName } from "../lib/member-detail-theme";
import { AiSummaryCard } from "./ai-summary-card";
import { MemberProfileActivityRow } from "./member-profile-activity-row";
import { MemberProfileSectionHeader } from "./member-profile-section-header";
import { MemberTabPending } from "./member-tab-pending";
import { ParliamentInlineLoadError } from "./parliament-load-error-page";

type Props = {
  readonly member: ParliamentMember;
};

function getQuestionStatusLabel(
  status: "raspuns" | "fara_raspuns_inregistrat",
): string {
  return status === "raspuns"
    ? i18n._(msg`Răspuns primit`)
    : i18n._(msg`Fără răspuns înregistrat`);
}

const QUESTION_KIND_LABELS: Readonly<Record<MemberQuestionKind, MessageDescriptor>> = {
  question: msg`Întrebare`,
  interpellation: msg`Interpelare`,
  question_or_interpellation: msg`Întrebare sau interpelare`,
  interpellation_pm: msg`Interpelare adresată prim-ministrului`,
  political_declaration: msg`Declarație politică`,
};

/**
 * Written questions and interpellations tab. The Senate lists its senators' political statements with their questions, so
 * a senator's entries are counted as records, and every entry says what it is.
 */
export function MemberIntrebariTab({ member }: Props) {
  const { data, isPending, isError, refetch } = useParliamentMemberProfile(
    member.memberId,
  );
  const memberName = formatMemberName(member.firstName, member.lastName);
  const locale = useParliamentLocale();
  const title = t`Întrebări și interpelări`;
  const isSenator = member.chamber === "senat";
  const intro = isSenator
    ? t`Întrebările și interpelările adresate de ${memberName} instituțiilor responsabile și declarațiile sale politice.`
    : t`Întrebările și interpelările adresate de ${memberName} instituțiilor responsabile.`;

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
          title={t`Întrebările nu au putut fi încărcate`}
          description={t`O eroare de citire nu înseamnă că acest parlamentar nu are întrebări înregistrate.`}
          onRetry={() => void refetch()}
        />
      </MemberProfileSectionHeader>
    );
  }

  const questions = data?.writtenQuestions ?? [];
  const total = data?.writtenQuestionsTotal;
  // The payload is the FIRST page. Saying so — with the real total — is the
  // difference between "here are 25 of 137" and implying 25 is the whole record.
  const isPartial = total !== undefined && total > questions.length;
  const shown = questions.length;
  const count = total ?? questions.length;
  // The noun follows the count; the counts stay bold and are printed as before.
  // „sau" for a senator: only the kinds of the entries on the page are known, not those of the older ones.
  const questionsNoun = isSenator
    ? plural(count, {
        one: "înregistrare: întrebare, interpelare sau declarație politică",
        few: "înregistrări: întrebări, interpelări sau declarații politice",
        other: "de înregistrări: întrebări, interpelări sau declarații politice",
      })
    : plural(count, {
        one: "întrebare sau interpelare înregistrată",
        few: "întrebări și interpelări înregistrate",
        other: "de întrebări și interpelări înregistrate",
      });

  return (
    <MemberProfileSectionHeader
      title={title}
      intro={intro}
    >
      <aside className={memberDetailNoticeClassName}>
        <p>
          {t`„Răspuns primit” apare la întrebările pentru care am găsit răspunsul în sursa parlamentară. Dacă lipsește, nu înseamnă că nu s-a răspuns. Rezumatul răspunsului este afișat când este disponibil.`}
        </p>
      </aside>

      {questions.length > 0 ? (
        <p className="text-sm text-parliament-muted">
          {isPartial ? (
            <Trans>
              Se afișează cele mai recente <span className="font-bold">{shown}</span> din{" "}
              <span className="font-bold">{count}</span> {questionsNoun}.
            </Trans>
          ) : (
            <Trans>
              <span className="font-bold">{count}</span> {questionsNoun}.
            </Trans>
          )}
        </p>
      ) : null}

      <div className="space-y-4">
        {questions.length > 0 ? (
          questions.map((entry) => {
            const submitted = entry.submittedAt ? formatVoteDayLong(entry.submittedAt, locale) : undefined;
            return (
            <div key={entry.questionId} className="space-y-3">
              <MemberProfileActivityRow
                title={getRecordTitle(entry)}
                meta={[
                  entry.kind ? i18n._(QUESTION_KIND_LABELS[entry.kind]) : undefined,
                  submitted ? t`Depusă ${submitted}` : undefined,
                  entry.status ? getQuestionStatusLabel(entry.status) : undefined,
                  entry.answerSummary,
                ]
                  .filter(Boolean)
                  .join(" · ")}
                trailing={
                  entry.status ? (
                    <span
                      className={`rounded-none px-2 py-1 text-xs font-semibold ${
                        entry.status === "raspuns"
                          ? "bg-parliament-success/10 text-parliament-commons"
                          : "bg-parliament-surface text-parliament-muted"
                      }`}
                    >
                      {getQuestionStatusLabel(entry.status)}
                    </span>
                  ) : undefined
                }
              />
              {entry.sourceUrl ? (
                <a
                  href={entry.sourceUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-sm text-parliament-link underline underline-offset-2 hover:text-parliament-link/80"
                >
                  {t`Sursa oficială`}
                  <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden />
                </a>
              ) : null}
              {entry.aiMetadata ? (
                <details className="group border border-parliament-resource/30 bg-parliament-resource/5">
                  <summary className="flex cursor-pointer list-none items-center gap-2 px-4 py-3 text-sm font-semibold text-parliament-resource marker:content-none">
                    <Sparkles className="h-4 w-4" aria-hidden />
                    {t`Rezumat generat de AI`}
                  </summary>
                  <div className="border-t border-parliament-resource/15 p-1">
                    <AiSummaryCard
                      className="border-0 border-l-0 bg-transparent p-4"
                      model={entry.aiMetadata.model}
                      summary={entry.aiMetadata.summary}
                      generatedAt={entry.aiMetadata.generatedAt}
                      topic={entry.aiMetadata.urgency}
                      domains={entry.aiMetadata.policyDomains}
                      keywords={[
                        ...entry.aiMetadata.issueTypes,
                        ...entry.aiMetadata.keywords,
                      ]}
                    />
                  </div>
                </details>
              ) : null}
            </div>
            );
          })
        ) : (
          <p className="text-base leading-7 text-parliament-muted">
            {t`Nu există întrebări publicate pentru acest parlamentar.`}
          </p>
        )}
      </div>
    </MemberProfileSectionHeader>
  );
}
