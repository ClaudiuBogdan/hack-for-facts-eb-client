import { Trans } from "@lingui/react/macro";
import { t } from "@lingui/core/macro";
import { Link } from "@tanstack/react-router";
import type { ElementType, ReactNode } from "react";
import { usePnrrCurrency } from "../../lib/usePnrrCurrency";
import { formatPnrrCurrency, formatPnrrPercentage, type PnrrCurrencyChoice } from "../../lib/formatting";
import type {
  PnrrEntityType,
  PnrrProject,
  PnrrProjectRecord,
  PnrrReportedProgress,
} from "@/schemas/pnrr";
import { PNRR_COMPONENTS } from "../../data/component-definitions";
import { PNRR_MEASURES } from "../../data/measure-definitions";
import { getMeasureTitle } from "../../lib/allocations";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from "@/components/ui/sheet";
import {
  ArrowRight,
  Building2,
  CalendarDays,
  Copy,
  Database,
  ExternalLink,
  Gauge,
  MapPin,
  Scale,
  Wallet,
  Wrench,
} from "lucide-react";
import { groupByRecord, isEuropeanInstitution } from "../../lib/comparisons";
import { getComparisonName, getComparisonText, getPaidMonth } from "../../lib/comparison-texts";
import { ComparedRecordNote } from "../compared-record-note";
import { formatNumber, getUserLocale } from "@/lib/utils";
import { PnrrEntityShortcutLinks } from "../PnrrEntityShortcutLinks";
import { PnrrProjectTitle, PnrrWithheldNote } from "../PnrrProjectTitle";
import { PossibleDuplicateNote } from "../possible-duplicate";
import { formatCurrency } from "@/lib/utils";
import { pnrrSourcePageUrl } from "../../lib/pnrr-source-url";
import { usePnrrDashboardReleaseId } from "../../lib/pnrr-release-context";

export function PnrrProjectDrawer({
  project,
  onClose,
}: {
  readonly project: PnrrProject | null;
  readonly onClose: () => void;
}) {
  const currency = usePnrrCurrency();
  // The API release the record comes from, named as in the catalog message.
  const PNRR_FILESET_ID = usePnrrDashboardReleaseId() ?? "—";
  const paidMonth = getPaidMonth();

  if (!project) return null;
  const comp = PNRR_COMPONENTS[project.componentCode];
  const measureName =
    PNRR_MEASURES[project.measureFullCode]?.nameRo ??
    getMeasureTitle(project.componentCode, project.measureCode);
  const techVal =
    typeof project.techProgress === "number" ? project.techProgress : null;
  const finVal =
    typeof project.finProgress === "number" ? project.finProgress : null;
  const componentColor = comp?.color ?? "var(--pnrr-blue)";
  const records = project.records ?? [project];
  const projectValue =
    project.listedFundingTotalRon ?? project.listedFundingRon;

  return (
    <Sheet open={!!project} onOpenChange={(open) => !open && onClose()}>
      <SheetContent className="w-full overflow-y-auto border-l-2 border-[var(--pnrr-border)] bg-[var(--pnrr-bg)] p-0 sm:max-w-xl">
        <SheetHeader className="border-b-2 border-[var(--pnrr-border)] bg-[var(--pnrr-card)] p-5 pr-12 text-left">
          <div className="mb-4 flex flex-wrap items-center gap-2">
            <span
              className="inline-flex h-9 items-center justify-center rounded-sm border-2 px-3 text-sm font-black"
              style={{ borderColor: componentColor, color: componentColor }}
            >
              {project.componentCode}
              {(project.variantCounts?.components ?? 0) > 0 &&
                ` +${project.variantCounts?.components ?? 0}`}
            </span>
            <span
              className="inline-flex h-9 items-center rounded-sm px-3 text-sm font-black text-white"
              style={{ backgroundColor: componentColor }}
            >
              {comp?.nameRo ?? project.componentCode}
            </span>
            {measureName && (
              <span className="inline-flex h-9 items-center gap-1.5 rounded-sm border-2 border-[var(--pnrr-border)] bg-[var(--pnrr-bg)] px-3 text-sm font-black text-[var(--pnrr-fg)]">
                {project.isReform ? (
                  <Scale className="h-4 w-4" />
                ) : (
                  <Wrench className="h-4 w-4" />
                )}
                {project.isReform ? (
                  <Trans>Reform</Trans>
                ) : (
                  <Trans>Investment</Trans>
                )}
              </span>
            )}
          </div>
          <SheetTitle className="text-left text-xl font-bold leading-snug text-[var(--pnrr-fg)]">
            <PnrrProjectTitle project={project} />
          </SheetTitle>
          <PnrrWithheldNote
            project={project}
            className="text-left text-sm text-[var(--pnrr-fg)]"
          />
          <SheetDescription className="text-left text-sm font-medium text-[var(--pnrr-muted)]">
            {project.measureFullCode}
            {measureName ? ` · ${measureName}` : ""}
          </SheetDescription>
        </SheetHeader>

        <div className="space-y-4 p-5">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <MetricBox
              icon={Wallet}
              label={t`Listed EU funding`}
              value={formatPnrrCurrency(projectValue, currency, "standard")}
              color={componentColor}
            />

            <MetricBox
              icon={Gauge}
              label={t`Funding`}
              value={(project.fundingSources ?? [project.fundingSource])
                .map(getFundingLabel)
                .join(" · ")}
              color={componentColor}
            />
          </div>

          <PossibleDuplicateNote measure={project.possibleDuplicateMeasure} />

          <div className="border-2 border-[var(--pnrr-border)] bg-[var(--pnrr-card)] p-4">
            <ProgressMeter
              label={t`Reported technical progress`}
              value={techVal}
              displayValue={formatProgressForRecord(project.techProgress)}
              missing={t`Technical percentage not published`}
              isCategorical={typeof project.techProgress === "string"}
              color={componentColor}
            />

            <div className="my-4 h-px bg-[var(--pnrr-border)]" />
            <ProgressMeter
              label={t`Reported financial progress`}
              value={finVal}
              displayValue={formatProgressForRecord(project.finProgress)}
              missing={t`Financial percentage not published`}
              isCategorical={typeof project.finProgress === "string"}
              color={componentColor}
            />
            {finVal !== null && (
              <p className="mt-2 text-sm text-[var(--pnrr-muted)]">
                <Trans>State at the end of {paidMonth}</Trans>
              </p>
            )}
          </div>

          <ProjectComparisons project={project} />

          <div className="border-2 border-[var(--pnrr-border)] bg-[var(--pnrr-card)]">
            <DetailRow icon={Building2} label={t`Beneficiary`}>
              <span>{project.beneficiary}</span>
            </DetailRow>
            <DetailRow label={t`CUI`}>
              <span className="inline-flex items-center gap-2">
                {project.cui ?? "—"}
                {project.cui && (
                  <button
                    type="button"
                    className="inline-flex h-6 w-6 items-center justify-center rounded-sm border border-[var(--pnrr-border)] text-[var(--pnrr-fg)] transition-colors hover:bg-[var(--pnrr-fg)] hover:text-[var(--pnrr-bg)]"
                    onClick={() => navigator.clipboard.writeText(project.cui!)}
                    aria-label={t`Copy CUI`}
                  >
                    <Copy className="h-3.5 w-3.5" />
                  </button>
                )}
              </span>
            </DetailRow>
            <DetailRow label="id_angajament">
              <span>{project.engagementId ?? "—"}</span>
            </DetailRow>
            <DetailRow label={t`Contract number`}>
              <span>{project.contractNumber ?? "—"}</span>
            </DetailRow>
            <DetailRow label={t`Records`}>
              <span>{formatNumber(records.length)}</span>
            </DetailRow>
            <DetailRow icon={CalendarDays} label={t`Commitment date`}>
              <span>{formatSourceDate(project.commitmentDate)}</span>
            </DetailRow>
            <DetailRow label={t`Implementation period`}>
              <span>
                {formatSourceDate(project.startDate)} –{" "}
                {formatSourceDate(project.endDate)}
              </span>
            </DetailRow>
            <DetailRow icon={MapPin} label={t`Location`}>
              <span>
                {formatProjectLocation(project.locality, project.county)}
              </span>
            </DetailRow>
            <DetailRow label={t`Beneficiary type`}>
              <span>
                {project.sourceBeneficiaryType ??
                  getEntityTypeLabel(project.entityType)}
              </span>
            </DetailRow>
            <DetailRow label={t`Impact`}>
              <span>{project.impact ?? "—"}</span>
            </DetailRow>
            <DetailRow label={t`CRI`}>
              <span>
                {project.cri}
                {project.criName ? ` · ${project.criName}` : ""}
              </span>
            </DetailRow>
          </div>

          <PnrrEntityShortcutLinks cui={project.cui} />

          {project.engagementId && (
            <Link
              to="/pnrr/proiecte/$projectKey"
              params={{
                projectKey: `mipe-engagement:${project.engagementId.trim()}`,
              }}
              className="flex min-h-11 w-full items-center justify-center gap-2 border-2 border-[var(--pnrr-border)] bg-[var(--pnrr-fg)] px-4 py-2 text-center text-sm font-black uppercase tracking-wide text-[var(--pnrr-bg)] transition-colors hover:bg-[var(--pnrr-card)] hover:text-[var(--pnrr-fg)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--pnrr-blue)]"
            >
              <ArrowRight className="h-4 w-4" />
              <Trans>Open the complete project page</Trans>
            </Link>
          )}

          <div className="border-2 border-[var(--pnrr-border)] bg-[var(--pnrr-card)] p-4">
            <h3 className="mb-3 text-sm font-black uppercase tracking-wide text-[var(--pnrr-fg)]">
              <Trans>Official records</Trans>
            </h3>
            <div className="space-y-3">
              {records.map((record) => (
                <ProjectRecordDetail
                  key={record.id}
                  record={record}
                  currency={currency}
                />
              ))}
            </div>
          </div>

          <div className="border-2 border-[var(--pnrr-border)] bg-[var(--pnrr-card)] p-4">
            <h3 className="mb-2 text-sm font-black uppercase tracking-wide text-[var(--pnrr-fg)]">
              <Trans>Provenance</Trans>
            </h3>
            <p className="text-sm leading-relaxed text-[var(--pnrr-muted)]">
              <Trans>
                MIPE PNRR project file set {PNRR_FILESET_ID}. This identifier
                does not claim a source observation date. The official record
                cards preserve the source unit and the published variants.
              </Trans>
            </p>
            <a
              href={pnrrSourcePageUrl(project.sourceUrl)}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-3 inline-flex items-center gap-2 text-sm font-black text-[var(--pnrr-fg)] underline underline-offset-4"
            >
              <Trans>Open the official MIPE dashboard</Trans>
              <ExternalLink className="h-4 w-4" />
            </a>
          </div>

          <div className="border-2 border-[var(--pnrr-border)] bg-[var(--pnrr-card)] p-4">
            <h3 className="mb-2 text-sm font-black uppercase tracking-wide text-[var(--pnrr-fg)]">
              <Trans>Component</Trans>
            </h3>
            <p className="text-sm leading-relaxed text-[var(--pnrr-fg)]">
              {comp?.descriptionRo ??
                t`No description exists for this component.`}
            </p>
          </div>
        </div>
        <DrawerFooterClose onClose={onClose} />
      </SheetContent>
    </Sheet>
  );
}

/** Under the two percentages: which comparisons the project matches, or why its contract is not compared. */
function ProjectComparisons({ project }: { readonly project: PnrrProject }) {
  const groups = groupByRecord(project.comparisonMatches);
  const isNotCompared = (project.records ?? [project]).some(isEuropeanInstitution);
  if (groups.length === 0 && !isNotCompared) return null;

  return (
    <div className="border-2 border-[var(--pnrr-border)] bg-[var(--pnrr-card)] p-4">
      <h3 className="mb-3 text-sm font-black uppercase tracking-wide text-[var(--pnrr-fg)]">
        <Trans>What is worth checking</Trans>
      </h3>
      <div className="space-y-3 text-sm leading-5 text-[var(--pnrr-fg)]">
        {groups.map(({ record, comparisons }, index) => (
          <div key={record.recordId} className="space-y-3">
            {comparisons.map((comparison) => (
              <div key={comparison}>
                <p className="font-bold">{getComparisonName(comparison)}</p>
                {/* Explained once, under the first record that raised it. */}
                {groups.findIndex((group) => group.comparisons.includes(comparison)) === index && <p>{getComparisonText(comparison)}</p>}
              </div>
            ))}
            <ComparedRecordNote record={record} recordCount={project.recordCount} withFigures />
          </div>
        ))}
        {isNotCompared && (
          <p>
            <Trans>
              Contract with a European institution: the money goes into a fund or
              a guarantee. We do not compare it.
            </Trans>
          </p>
        )}
      </div>
    </div>
  );
}

function formatProjectLocation(locality: string, county: string): string {
  if (!locality) return county || "—";
  if (!county) return locality;
  if (
    normalizeLocationForDisplay(locality) ===
    normalizeLocationForDisplay(county)
  ) {
    return locality;
  }

  return `${locality}, ${county}`;
}

function normalizeLocationForDisplay(value: string): string {
  return value
    .toLocaleLowerCase("ro-RO")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z]/g, "");
}

function ProjectRecordDetail({
  record,
  currency,
}: {
  readonly record: PnrrProjectRecord;
  readonly currency: PnrrCurrencyChoice;
}) {
  return (
    <div className="border border-[var(--pnrr-border)] bg-[var(--pnrr-bg)] p-3">
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <span className="border border-[var(--pnrr-border)] px-2 py-1 text-xs font-black text-[var(--pnrr-fg)]">
          {record.componentCode}
        </span>
        <span className="border border-[var(--pnrr-border)] px-2 py-1 text-xs font-black text-[var(--pnrr-fg)]">
          {record.measureFullCode}
        </span>
        <span className="ml-auto text-sm font-black tabular-nums text-[var(--pnrr-fg)]">
          {formatPnrrCurrency(record.sourceValueRon ?? record.listedFundingRon, currency, "standard")}
        </span>
      </div>
      {record.repeatsOtherRecord && (
        <p className="mb-2 text-right text-xs font-bold text-[var(--pnrr-fg)]">
          <Trans>Not in the total: it repeats the same contract.</Trans>
        </p>
      )}
      <dl className="grid grid-cols-2 gap-x-3 gap-y-1 text-xs text-[var(--pnrr-muted)]">
        <RecordField label={t`Contract`} value={record.contractNumber ?? "—"} />
        <RecordField
          label={t`Funding`}
          value={getFundingLabel(record.fundingSource)}
        />
        <RecordField label={t`CRI`} value={record.cri || "—"} />
        <RecordField label={t`CRI name`} value={record.criName ?? "—"} />
        <RecordField label={t`County`} value={record.county || "—"} />
        <RecordField label={t`Locality`} value={record.locality || "—"} />
        <RecordField
          label={t`Commitment date`}
          value={formatSourceDate(record.commitmentDate)}
        />
        <RecordField
          label={t`Start date`}
          value={formatSourceDate(record.startDate)}
        />
        <RecordField
          label={t`End date`}
          value={formatSourceDate(record.endDate)}
        />
        <RecordField
          label={t`Source beneficiary type`}
          value={record.sourceBeneficiaryType ?? "—"}
        />
        <RecordField label={t`Impact`} value={record.impact ?? "—"} />
        <RecordField
          label={t`Total value (RON)`}
          value={formatRonValue(record.totalValueRon)}
        />
        <RecordField
          label={t`EU funds (RON)`}
          value={formatRonValue(record.sourceValueRon)}
        />
        <RecordField
          label={t`Legacy source value (EUR)`}
          value={formatEurValue(record.sourceValueEur)}
        />
        <RecordField
          label={t`National contribution (RON)`}
          value={formatRonValue(record.nationalContributionRon)}
        />
        <RecordField
          label={t`VAT (RON)`}
          value={formatRonValue(record.vatValueRon)}
        />
        <RecordField
          label={t`Ineligible value (RON)`}
          value={formatRonValue(record.ineligibleValueRon)}
        />
        <RecordField
          label={t`Technical`}
          value={formatProgressForRecord(record.techProgress)}
        />
        <RecordField
          label={t`Financial`}
          value={formatProgressForRecord(record.finProgress)}
        />
      </dl>
    </div>
  );
}

function formatSourceDate(value: string | null | undefined): string {
  if (!value) return "—";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return parsed.toLocaleDateString(getUserLocale(), {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    timeZone: "Europe/Bucharest",
  });
}

function formatRonValue(value: number | null | undefined): string {
  if (value === null || value === undefined) return "—";
  return formatCurrency(value, "standard", "RON");
}

function formatEurValue(value: number | null | undefined): string {
  if (value === null || value === undefined) return "—";
  return formatCurrency(value, "standard", "EUR");
}

function RecordField({
  label,
  value,
}: {
  readonly label: string;
  readonly value: string;
}) {
  return (
    <div className="min-w-0">
      <dt className="font-black uppercase tracking-wide">{label}</dt>
      <dd className="truncate text-[var(--pnrr-fg)]" title={value}>
        {value}
      </dd>
    </div>
  );
}

function formatProgressForRecord(progress: PnrrReportedProgress): string {
  if (progress === null) return t`No data`;
  if (progress === "under-30-reported") {
    return t`Under 30% (reported category)`;
  }
  if (progress === "in-implementation") {
    return t`In implementation (percentage not published)`;
  }
  return formatPnrrPercentage(progress);
}

function DrawerFooterClose({ onClose }: { readonly onClose: () => void }) {
  return (
    <div className="sticky bottom-0 border-t-2 border-[var(--pnrr-border)] bg-[var(--pnrr-bg)] p-4">
      <button
        type="button"
        onClick={onClose}
        className="flex h-11 w-full items-center justify-center border-2 border-[var(--pnrr-border)] bg-[var(--pnrr-fg)] px-4 text-sm font-black uppercase tracking-wide text-[var(--pnrr-bg)] transition-colors hover:bg-[var(--pnrr-card)] hover:text-[var(--pnrr-fg)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--pnrr-blue)]"
      >
        <Trans>Close</Trans>
      </button>
    </div>
  );
}

function MetricBox({
  icon: Icon,
  label,
  value,
  color,
}: {
  readonly icon: ElementType;
  readonly label: string;
  readonly value: string;
  readonly color: string;
}) {
  return (
    <div className="border-2 border-[var(--pnrr-border)] bg-[var(--pnrr-card)] p-4">
      <div className="mb-3 flex items-center gap-2 text-xs font-black uppercase tracking-wide text-[var(--pnrr-muted)]">
        <Icon className="h-4 w-4" style={{ color }} />
        {label}
      </div>
      <div className="text-xl font-black leading-tight text-[var(--pnrr-fg)] [overflow-wrap:anywhere]">
        {value}
      </div>
    </div>
  );
}

function ProgressMeter({
  label,
  value,
  displayValue,
  missing,
  isCategorical = false,
  color,
}: {
  readonly label: string;
  readonly value: number | null;
  readonly displayValue: string;
  /** Said in place of the bar when the ministry gives no percentage. */
  readonly missing: string;
  readonly isCategorical?: boolean;
  readonly color: string;
}) {
  return (
    <div>
      <div className="mb-2 flex items-center justify-between gap-3">
        <span className="text-sm font-black uppercase tracking-wide text-[var(--pnrr-fg)]">
          {label}
        </span>
        <span className="text-sm font-black tabular-nums text-[var(--pnrr-fg)]">
          {value === null && !isCategorical ? "—" : displayValue}
        </span>
      </div>
      {isCategorical ? (
        <div className="flex min-h-9 items-center border-2 border-dashed border-[var(--pnrr-border)] px-3 text-xs font-black uppercase tracking-wide text-[var(--pnrr-muted)]">
          <Database className="mr-2 h-4 w-4 shrink-0" />
          <Trans>Reported category; exact percentage not published</Trans>
        </div>
      ) : value == null ? (
        <div className="flex h-9 items-center border-2 border-dashed border-[var(--pnrr-border)] px-3 text-xs font-black uppercase tracking-wide text-[var(--pnrr-muted)]">
          <Database className="mr-2 h-4 w-4" />
          {missing}
        </div>
      ) : (
        <div
          className="h-3 border-2 border-[var(--pnrr-border)]"
          style={{ backgroundColor: `${color}24` }}
        >
          <div
            className="h-full"
            style={{
              width: `${Math.min(value, 100)}%`,
              backgroundColor: color,
            }}
          />
        </div>
      )}
    </div>
  );
}

function DetailRow({
  icon: Icon,
  label,
  children,
}: {
  readonly icon?: ElementType;
  readonly label: string;
  readonly children: ReactNode;
}) {
  return (
    <div className="grid grid-cols-[140px_1fr] gap-3 border-b border-[var(--pnrr-border)] px-4 py-3 last:border-b-0">
      <span className="inline-flex items-center gap-2 text-xs font-black uppercase tracking-wide text-[var(--pnrr-muted)]">
        {Icon && <Icon className="h-4 w-4" />}
        {label}
      </span>
      <span className="min-w-0 text-right text-sm font-medium text-[var(--pnrr-fg)]">
        {children}
      </span>
    </div>
  );
}

function getFundingLabel(source: PnrrProject["fundingSource"]): string {
  if (source === "grant") return t`Grant`;
  if (source === "loan") return t`Loan`;
  return t`Grant + loan`;
}

function getEntityTypeLabel(type: PnrrEntityType): string {
  if (type === "private") return t`Private / non-public`;
  return t`Public`;
}
