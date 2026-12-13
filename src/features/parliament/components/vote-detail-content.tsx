import { t } from "@lingui/core/macro";
import { Link } from "@tanstack/react-router";
import { ExternalLink } from "lucide-react";
import type { ParliamentVoteDetail } from "@/schemas/parliament";
import type { VoteTab } from "../lib/vote-detail-search";
import { exportVoteDetailAsCsv } from "../api/parliament-api-sync";
import { downloadCsv, formatVoteDayLong } from "../lib/formatting";
import { cn } from "@/lib/utils";
import { useParliamentLocale } from "../hooks/use-parliament-locale";
import { parliamentSiteKeys } from "../lib/parliament-list-address";
import {
  VOTE_DETAIL_SURFACE,
  voteDetailCardClassName,
  voteDetailPageContainerClassName,
} from "../lib/vote-detail-theme";
import { ParliamentRecordWayBack } from "./parliament-way-back-line";
import { VoteDetailHero } from "./vote-detail-hero";
import {
  VoteIndividualVotesSection,
  type VoteIndividualVotesTabStateProps,
} from "./vote-individual-votes-section";
import { ParliamentToTopButton } from "./parliament-to-top-button";
import { VotePartyChart } from "./vote-party-chart";
import { VoteRelatedBillsCard } from "./vote-related-bills-card";

type BaseProps = {
  readonly detail: ParliamentVoteDetail;
  readonly groupColors: Readonly<Record<string, string>>;
  readonly memberJudete: Readonly<Record<string, string>>;
};

type ControlledVoteTabProps = {
  /**
   * The tab the URL names, paired with the callback that updates route search.
   */
  readonly activeVoteTab: VoteTab;
  readonly onVoteTabChange: (tab: VoteTab) => void;
};

type UncontrolledVoteTabProps = {
  readonly activeVoteTab?: never;
  readonly onVoteTabChange?: never;
};

type Props = BaseProps & (ControlledVoteTabProps | UncontrolledVoteTabProps);

/** UK Parliament division detail page */
export function VoteDetailContent({
  detail,
  groupColors,
  memberJudete,
  activeVoteTab,
  onVoteTabChange,
}: Props) {
  const locale = useParliamentLocale();
  // The SOURCE division number when there is one; otherwise the vote's date. The
  // old `?? 1` labelled every division-less vote "Divizare 1".
  const { divisionNumber, heldAt } = detail;
  const day = heldAt ? formatVoteDayLong(heldAt, locale) : undefined;
  const divisionLabel =
    divisionNumber !== undefined
      ? t`Divizare ${divisionNumber}`
      : day
        ? t`Vot din ${day}`
        : t`Vot`;
  const voteTabProps: VoteIndividualVotesTabStateProps =
    activeVoteTab !== undefined && onVoteTabChange !== undefined
      ? {
          activeTab: activeVoteTab,
          onActiveTabChange: onVoteTabChange,
        }
      : {};

  return (
    <div
      className="min-h-screen"
      style={{ backgroundColor: VOTE_DETAIL_SURFACE }}
    >
      <ParliamentRecordWayBack
        container={voteDetailPageContainerClassName}
        section="voturi"
        record={divisionLabel}
      />

      <VoteDetailHero detail={detail} />

      <div className={cn(voteDetailPageContainerClassName, "pb-8 pt-6")}>
        {/* W1.3 resolution contract. The role-bearing edges when the resolver
            asserted a bill; otherwise an EXPLICIT state, never a silent gap and
            never the legacy scalar key.

            The old fallback rendered `relatedBillId` whenever it happened to be
            set, which asserted a bill for divisions the resolver had refused to
            resolve. It is now reachable only when the resolver actually
            asserted one. */}
        {detail.billLinks.length > 0 ? (
          <VoteRelatedBillsCard
            links={detail.billLinks}
            outcome={detail.outcome}
            voteSubject={detail.voteSubject}
          />
        ) : detail.resolutionStatus === "conflict" ? (
          <div className="mb-6 border border-parliament-border bg-parliament-card px-5 py-4">
            <p className="text-sm font-bold text-parliament-muted">
              {t`Proiect de lege neconfirmat`}
            </p>
            <p className="mt-1 text-sm text-parliament-muted">
              {t`Sursele indică mai multe proiecte de lege diferite pentru acest vot, așa că niciunul nu este prezentat ca fiind cel corect.`}
            </p>
          </div>
        ) : detail.resolutionStatus === "unresolved" ? (
          <div className="mb-6 border border-parliament-border bg-parliament-card px-5 py-4">
            <p className="text-sm font-bold text-parliament-muted">
              {t`Fără proiect de lege asociat`}
            </p>
            <p className="mt-1 text-sm text-parliament-muted">
              {t`Nu există dovezi suficiente pentru a lega acest vot de un proiect de lege. Aceasta nu înseamnă că votul nu a avut unul.`}
            </p>
          </div>
        ) : detail.relatedBillId &&
          (detail.resolutionStatus === "resolved" ||
            detail.resolutionStatus === "adjudicated") ? (
          <div className="mb-6 border border-parliament-border bg-parliament-card px-5 py-4">
            <p className="text-sm text-parliament-muted">
              {t`Vot asociat proiectului de lege`}
            </p>
            <Link
              to="/parlament/proiecte/$billId"
              search={parliamentSiteKeys as never}
              params={{ billId: detail.relatedBillId }}
              className="mt-1 inline-block text-base font-bold text-parliament-link underline underline-offset-2 hover:text-parliament-link/80"
            >
              {t`Vezi proiectul de lege`}
            </Link>
          </div>
        ) : null}

        {detail.sourceUrl ? (
          <a
            href={detail.sourceUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="mb-6 inline-flex items-center gap-1.5 text-sm font-semibold text-parliament-link underline underline-offset-2 hover:text-parliament-link/80"
          >
            {t`Sursa oficială a votului`}
            <ExternalLink className="h-3.5 w-3.5" aria-hidden />
          </a>
        ) : null}

        <section className={cn(voteDetailCardClassName, "overflow-visible")}>
          <VotePartyChart
            embedded
            groups={detail.groupBreakdown}
            groupColors={groupColors}
            pentruTotal={detail.tally.pentru}
            impotrivaTotal={detail.tally.impotriva}
            onDownloadResults={() => {
              downloadCsv(
                `${detail.voteId}.csv`,
                exportVoteDetailAsCsv(detail),
              );
            }}
          />

          <div
            className="border-t border-parliament-border"
            role="separator"
            aria-hidden
          />

          <VoteIndividualVotesSection
            embedded
            detail={detail}
            groupColors={groupColors}
            memberJudete={memberJudete}
            {...voteTabProps}
          />
        </section>
      </div>
      <ParliamentToTopButton />
    </div>
  );
}
