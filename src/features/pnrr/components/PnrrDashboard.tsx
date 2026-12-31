import { lazy, Suspense, useMemo, useState } from "react";
import { Trans } from "@lingui/react/macro";
import { t } from "@lingui/core/macro";
import {
  usePnrrAnomalyModel,
  usePnrrBeneficiaryPage,
  usePnrrFilterFacets,
  usePnrrMapModel,
  usePnrrProjectPage,
  usePnrrServerOverview,
} from "../hooks/usePnrrData";
import {
  getPnrrFactReleaseId,
  usePnrrLiveStatus,
} from "../hooks/use-pnrr-live-data";
import { usePnrrFilterState } from "../hooks/usePnrrFilterState";
import {
  getActiveFilterCount,
  hasPnrrDataFilters,
} from "../lib/active-filters";
import { getPnrrExportSearch } from "../lib/export-search";
import { PnrrCurrencyProvider } from "../lib/PnrrCurrencyProvider";
import { convertPnrrValue } from "../lib/formatting";
import { PnrrCurrencyNote } from "./pnrr-currency-note";
import { PnrrDashboardReleaseContext } from "../lib/pnrr-release-context";
import { PnrrContentSkeleton } from "./PnrrSkeleton";
import { PnrrHeader } from "./PnrrHeader";
import { PnrrOverviewDetails } from "./pnrr-headlines";
import { PnrrOverview } from "./tabs/PnrrOverview";
import {
  PnrrFilterSheet,
  PnrrFilterTriggerButton,
} from "./filters/PnrrFilterSheet";
import { PnrrInfoSheet } from "./filters/PnrrInfoSheet";
import { PnrrExportButton } from "./table/PnrrExportButton";
import { Button } from "@/components/ui/button";
import { SignInToSeeMore } from "@/components/auth/sign-in-to-see-more";
import {
  useHoldLaterPage,
  usePagingGate,
} from "@/components/auth/use-paging-gate";
import { isAuthRequired } from "@/lib/api/auth-required";
import { AlertTriangle, Info, RefreshCw } from "lucide-react";
import type { PnrrSearchState } from "@/schemas/pnrr";
import type { PnrrWorkerAnomalyModel } from "../workers/pnrr-worker-types";

// Load each explorer tab only when requested. The SSR overview and its filter controls stay eager.
const PnrrProjectsView = lazy(() =>
  import("./tabs/PnrrProjectsView").then((module) => ({ default: module.PnrrProjectsView })),
);
const PnrrAnomaliesView = lazy(() =>
  import("./tabs/PnrrAnomaliesView").then((module) => ({ default: module.PnrrAnomaliesView })),
);
const PnrrBeneficiariesView = lazy(() =>
  import("./tabs/PnrrBeneficiariesView").then((module) => ({ default: module.PnrrBeneficiariesView })),
);
const PnrrMapView = lazy(() =>
  import("./PnrrMapView").then((module) => ({ default: module.PnrrMapView })),
);

/*
 * The PNRR dashboard. Every figure comes from the web server, which runs the
 * dashboard's query model over the active API release: the overview (in the
 * server render when it is in memory), then only the page, model or detail
 * the reader opens. The browser downloads no dataset and no file set. The
 * release read pins every request, so all panels show the same release.
 */
export function PnrrDashboard() {
  const filterState = usePnrrFilterState();
  const [filterSheetOpen, setFilterSheetOpen] = useState(false);
  const [infoSheetOpen, setInfoSheetOpen] = useState(false);

  const view = filterState.search.view ?? "overview";

  const status = usePnrrLiveStatus();
  const release = status.data?.pnrrCurrentRelease ?? null;
  const releaseId = getPnrrFactReleaseId(release) ?? null;

  return (
    <PnrrDashboardReleaseContext value={releaseId}>
      <PnrrDashboardContent
        filterState={filterState}
        view={view}
        status={status}
        filterSheetOpen={filterSheetOpen}
        onFilterSheetOpenChange={setFilterSheetOpen}
        infoSheetOpen={infoSheetOpen}
        onInfoSheetOpenChange={setInfoSheetOpen}
      />
    </PnrrDashboardReleaseContext>
  );
}

function PnrrDashboardContent({
  filterState,
  view,
  status,
  filterSheetOpen,
  onFilterSheetOpenChange,
  infoSheetOpen,
  onInfoSheetOpenChange,
}: {
  readonly filterState: ReturnType<typeof usePnrrFilterState>;
  readonly view: NonNullable<
    ReturnType<typeof usePnrrFilterState>["search"]["view"]
  >;
  readonly status: ReturnType<typeof usePnrrLiveStatus>;
  readonly filterSheetOpen: boolean;
  readonly onFilterSheetOpenChange: (open: boolean) => void;
  readonly infoSheetOpen: boolean;
  readonly onInfoSheetOpenChange: (open: boolean) => void;
}) {
  const search = filterState.search;
  const release = status.data?.pnrrCurrentRelease ?? null;
  const releaseId = getPnrrFactReleaseId(release) ?? null;

  // The paging rule (owner, 1 December 2026): a later page of the projects,
  // anomalies or beneficiaries list is read once the visitor is known to be
  // signed in; until then, and for an anonymous visitor, the first page. The
  // address keeps the page asked for.
  const holdPage = useHoldLaterPage((search.page ?? 1) > 1);
  const holdBeneficiaryPage = useHoldLaterPage(
    (search.beneficiaryPage ?? 1) > 1,
  );
  const readSearch = heldSearch(search, holdPage, holdBeneficiaryPage);

  // The header needs the overview's totals on every tab; each tab reads only
  // its own page or model, for the filters on screen.
  const serverOverviewQuery = usePnrrServerOverview(search, { enabled: true });
  const projectPageQuery = usePnrrProjectPage(readSearch, {
    enabled: view === "projects",
  });
  const beneficiaryPageQuery = usePnrrBeneficiaryPage(readSearch, {
    enabled: view === "beneficiaries",
  });
  const anomalyModelQuery = usePnrrAnomalyModel(readSearch, {
    enabled: view === "anomalies",
  });
  const mapModelQuery = usePnrrMapModel(search, "total-value", {
    enabled: view === "map",
  });
  const facetsQuery = usePnrrFilterFacets({ enabled: filterSheetOpen });

  const viewQuery =
    view === "projects"
      ? projectPageQuery
      : view === "beneficiaries"
        ? beneficiaryPageQuery
        : view === "anomalies"
          ? anomalyModelQuery
          : view === "map"
            ? mapModelQuery
            : serverOverviewQuery;

  const serverOverview = serverOverviewQuery.data;
  const summary = serverOverview ?? null;

  const uatLabelsBySiruta = useMemo(() => {
    const labels = new Map<string, string>();

    for (const uat of facetsQuery.data?.uats ?? []) {
      labels.set(uat.value, uat.label);
    }
    for (const uat of serverOverview?.labels.uats ?? []) {
      labels.set(uat.siruta, uat.label);
    }

    return labels;
  }, [facetsQuery.data?.uats, serverOverview?.labels.uats]);
  const beneficiaryNamesByCui = useMemo(() => {
    const labels = new Map<string, string>();

    for (const beneficiary of [
      ...(beneficiaryPageQuery.data?.rows ?? []),
      ...(serverOverview?.labels.beneficiaries ?? []),
    ]) {
      if (!beneficiary.cui || !beneficiary.name) continue;

      const cui = beneficiary.cui.replace(/\D/g, "");
      if (!cui) continue;

      const existing = labels.get(cui);
      if (!existing || beneficiary.name.localeCompare(existing, "ro") < 0) {
        labels.set(cui, beneficiary.name);
      }
    }

    return labels;
  }, [beneficiaryPageQuery.data?.rows, serverOverview?.labels.beneficiaries]);
  const hasScopedFilters = hasPnrrDataFilters(search);

  const filteredAggregates = summary?.overview.aggregates;

  // An abstained release is an answer, not an outage: it is shown as the
  // error state with the release's own limitation, and nothing is read.
  // A failed background re-read keeps the release already shown.
  const releaseError = release
    ? release.state === "abstained"
      ? new Error(release.limitation)
      : null
    : (status.error ?? null);
  const isReleasePending = !release && !releaseError && status.isLoading;

  // The summary carries the exchange rates: a tab waits for it, so its amounts
  // never change currency on screen.
  const isSummaryPending = summary === null && serverOverviewQuery.isLoading;
  const isViewReady =
    view === "overview"
      ? summary !== null
      : viewQuery.data !== undefined && !isSummaryPending;
  const loading =
    !isViewReady &&
    (isReleasePending ||
      (!releaseError && (viewQuery.isLoading || isSummaryPending)));
  const loadError = !isViewReady
    ? (releaseError ?? viewQuery.error ?? serverOverviewQuery.error)
    : null;
  // Without a usable release there is nothing to ask for: retry re-reads it.
  const retryQuery = releaseId === null ? status : viewQuery;
  // The list on screen past its first page: the sign-in control in its pager
  // for a visitor who is not signed in, and in place of a later page the
  // server refused (never retried, never shown as a failure).
  const listGate = usePagingGate({
    hasMore:
      view === "projects"
        ? hasLaterPage(projectPageQuery.data)
        : view === "beneficiaries"
          ? hasLaterPage(beneficiaryPageQuery.data)
          : view === "anomalies"
            ? anomalyHasLaterPage(anomalyModelQuery.data, search, holdPage)
            : false,
    error: viewQuery.error,
  });

  const headerProjectCount = filteredAggregates?.projectCount ?? 0;
  const officialAllocatedTotalEur =
    summary?.meta.officialAllocatedTotalEur ?? null;
  const isUsingOfficialHeaderTotal =
    !hasScopedFilters &&
    typeof officialAllocatedTotalEur === "number" &&
    officialAllocatedTotalEur > 0;
  const currency = search.currency ?? "EUR";
  const rates = summary?.meta.exchangeRates ?? null;
  const headerTotal = isUsingOfficialHeaderTotal
    ? convertPnrrValue(officialAllocatedTotalEur, { currency, rates }, "EUR")
    : convertPnrrValue(filteredAggregates?.rawTotalValue ?? 0, { currency, rates });
  const isHeaderLoading =
    !summary &&
    (isReleasePending || (!releaseError && serverOverviewQuery.isLoading));

  const page = (
    <div
      className="min-h-screen min-w-0 max-w-full"
      style={{ backgroundColor: "var(--pnrr-bg)" }}
    >
      <PnrrHeader
        projectsCount={headerProjectCount}
        totalValue={headerTotal.amount}
        totalValueCurrency={headerTotal.currency}
        totalValueLabel={
          isUsingOfficialHeaderTotal ? t`total allocated` : t`listed EU funding`
        }
        view={view}
        onViewChange={filterState.setView}
        filterState={filterState}
        beneficiaryNamesByCui={beneficiaryNamesByCui}
        uatLabelsBySiruta={uatLabelsBySiruta}
        isLoading={isHeaderLoading}
        releaseId={releaseId}
        snapshotDate={release?.lanes.find((lane) => lane.lane === "mipe_projects")?.asOf}
        actions={
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="icon"
              className="h-9 w-9 rounded-none border-2 border-[var(--pnrr-border)] bg-[var(--pnrr-card)] text-[var(--pnrr-fg)] hover:bg-[var(--pnrr-fg)] hover:text-[var(--pnrr-bg)]"
              onClick={() => onInfoSheetOpenChange(true)}
              aria-label={t`Data information`}
            >
              <Info className="h-5 w-5" />
            </Button>
            <PnrrFilterTriggerButton
              activeCount={getActiveFilterCount(search)}
              onClick={() => onFilterSheetOpenChange(true)}
            />

            <div className="hidden sm:block">
              <PnrrExportButton search={getPnrrExportSearch(search)} releaseId={releaseId} />
            </div>
          </div>
        }
      />

      {rates && (
        <div className="mx-auto mt-4 max-w-7xl px-4 sm:px-6 lg:px-8">
          <p className="flex items-start gap-2 text-sm leading-5 text-[var(--pnrr-muted)]">
            <Info aria-hidden className="mt-0.5 size-4 shrink-0" />
            <PnrrCurrencyNote />
          </p>
        </div>
      )}

      {/* Tab Content */}
      <main
        id={`pnrr-panel-${view}`}
        role="tabpanel"
        aria-labelledby={`pnrr-tab-${view}`}
        className="mx-auto min-w-0 max-w-7xl px-4 py-8 sm:px-6 lg:px-8"
      >
        {loading ? (
          <PnrrContentSkeleton />
        ) : !isViewReady && isAuthRequired(loadError) ? (
          // A later page refused: the sign-in control, not a failure to retry.
          <section
            className="flex justify-center border-2 border-[var(--pnrr-border)] bg-[var(--pnrr-card)] p-8"
            style={{ borderRadius: "6px" }}
          >
            <SignInToSeeMore state={listGate === "renew" ? "renew" : "sign-in"} />
          </section>
        ) : !isViewReady ? (
          // `loading` and `loadError` do not cover every dataless state: with
          // the default `networkMode: 'online'`, an offline browser parks the
          // query at `fetchStatus: 'paused'`, where `isLoading` and `isError`
          // are both false and `data` is undefined. Without this branch the
          // render would fall through and dereference `undefined`.
          <PnrrDataErrorState
            error={loadError}
            isRetrying={retryQuery.isRefetching}
            onRetry={() => {
              void retryQuery.refetch();
            }}
          />
        ) : view === "overview" ? (
          summary && (
            <PnrrOverview
              aggregates={summary.overview.aggregates}
              filterState={filterState}
              overview={summary.overview}
              officialAllocatedTotalEur={officialAllocatedTotalEur}
              officialReceivedTotalEur={summary.meta.officialReceivedTotalEur ?? null}
              officialPaidTotalEur={summary.meta.officialPaidTotalEur}
              release={release?.releaseId === summary.fileSetId ? release : null}
            />
          )
        ) : (
          <Suspense fallback={<PnrrContentSkeleton />}>
            {view === "projects" && projectPageQuery.data && (
              <PnrrProjectsView
                page={projectPageQuery.data}
                projectRecordCount={filteredAggregates?.projectRecordCount ?? 0}
                filterState={filterState}
                isPageStatePending={projectPageQuery.isPlaceholderData}
                gate={listGate}
                isPageHeld={holdPage}
              />
            )}
            {view === "map" && mapModelQuery.data && (
              <PnrrMapView
                model={mapModelQuery.data.mapModel}
                filterState={filterState}
              />
            )}
            {view === "beneficiaries" && beneficiaryPageQuery.data && (
              <PnrrBeneficiariesView
                page={beneficiaryPageQuery.data}
                filterState={filterState}
                gate={listGate}
              />
            )}
            {view === "anomalies" && anomalyModelQuery.data && (
              <PnrrAnomaliesView
                model={anomalyModelQuery.data}
                aggregates={filteredAggregates}
                filterState={filterState}
                isPageStatePending={anomalyModelQuery.isPlaceholderData}
                gate={listGate}
                isPageHeld={holdPage}
              />
            )}
          </Suspense>
        )}
        {/* The help names a contract left out of the totals and points to the bottom of the page, on every tab. */}
        {view !== "overview" && filteredAggregates?.repeatedContract && (
          <div className="mt-8">
            <PnrrOverviewDetails
              stats={filteredAggregates}
              filtered={hasScopedFilters}
              release={release?.releaseId === serverOverview?.fileSetId ? release : null}
            />
          </div>
        )}
      </main>

      {/* Data source disclaimer */}
      <footer
        className="border-t-2 border-[var(--pnrr-border)] py-6"
        style={{ backgroundColor: "var(--pnrr-bg)" }}
      >
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <p className="text-center text-sm text-[var(--pnrr-muted)]">
            <Trans>Data source</Trans>:{" "}
            <a
              href="https://mfe.gov.ro/pnrr-dashboard"
              target="_blank"
              rel="noopener noreferrer"
              className="font-bold text-[var(--pnrr-fg)] underline underline-offset-4 hover:text-[var(--pnrr-muted)]"
            >
              <Trans>Ministry of Investments and European Projects</Trans>
            </a>
          </p>
        </div>
      </footer>

      <PnrrInfoSheet
        open={infoSheetOpen}
        onOpenChange={onInfoSheetOpenChange}
        releaseId={releaseId}
        leavesOutRepeatedContract={filteredAggregates?.repeatedContract != null}
      />
      {filterSheetOpen && (
        <PnrrFilterSheet
          open={filterSheetOpen}
          onOpenChange={onFilterSheetOpenChange}
          facets={facetsQuery.data ?? null}
          filterState={filterState}
          showTrigger={false}
        />
      )}
    </div>
  );

  return (
    <PnrrCurrencyProvider currency={currency} rates={rates}>
      {page}
    </PnrrCurrencyProvider>
  );
}

/** The search the lists read: page 1 where a later page is held (the address keeps the one asked for). */
function heldSearch(
  search: Partial<PnrrSearchState>,
  holdPage: boolean,
  holdBeneficiaryPage: boolean,
): Partial<PnrrSearchState> {
  if (!holdPage && !holdBeneficiaryPage) return search;
  return {
    ...search,
    ...(holdPage ? { page: 1 } : {}),
    ...(holdBeneficiaryPage ? { beneficiaryPage: 1 } : {}),
  };
}

function hasLaterPage(
  page: { readonly page?: number; readonly totalPages?: number } | undefined,
): boolean {
  return (
    page?.page !== undefined &&
    page.totalPages !== undefined &&
    page.page < page.totalPages
  );
}

/** As `PnrrAnomaliesView` pages its model: the page read (1 while held) against the pages its count makes. */
function anomalyHasLaterPage(
  model: PnrrWorkerAnomalyModel | undefined,
  search: Partial<PnrrSearchState>,
  holdPage: boolean,
): boolean {
  if (!model) return false;
  const totalPages = Math.max(
    1,
    Math.ceil(model.totalCount / (search.pageSize ?? 25)),
  );
  const page = holdPage ? 1 : Math.min(Math.max(1, search.page ?? 1), totalPages);
  return page < totalPages;
}

function PnrrDataErrorState({
  error,
  isRetrying,
  onRetry,
}: {
  readonly error: unknown;
  readonly isRetrying: boolean;
  readonly onRetry: () => void;
}) {
  const errorMessage =
    error instanceof Error ? error.message : t`Error loading data`;

  return (
    <section
      className="border-2 border-[var(--pnrr-border)] bg-[var(--pnrr-card)] p-8"
      style={{ borderRadius: "6px" }}
    >
      <div className="mx-auto flex max-w-xl flex-col items-center text-center">
        <div className="border-2 border-[var(--pnrr-border)] bg-[var(--pnrr-bg)] p-4">
          <AlertTriangle className="h-8 w-8 text-[var(--pnrr-orange)]" />
        </div>
        <h2 className="mt-4 text-xl font-black text-[var(--pnrr-fg)]">
          <Trans>Could not load PNRR data</Trans>
        </h2>
        <p className="mt-2 text-sm text-[var(--pnrr-muted)]">
          <Trans>Check the connection and try again.</Trans>
        </p>
        <p className="mt-3 max-w-full break-words border-2 border-[var(--pnrr-border)] bg-[var(--pnrr-bg)] px-3 py-2 text-xs text-[var(--pnrr-muted)]">
          {errorMessage}
        </p>
        <Button
          type="button"
          onClick={onRetry}
          disabled={isRetrying}
          className="mt-5 h-10 rounded-none border-2 border-[var(--pnrr-border)] bg-[var(--pnrr-fg)] px-4 text-sm font-black uppercase tracking-wide text-[var(--pnrr-bg)] hover:bg-[var(--pnrr-card)] hover:text-[var(--pnrr-fg)]"
        >
          <RefreshCw
            className={`mr-2 h-4 w-4 ${isRetrying ? "animate-spin" : ""}`}
          />
          <Trans>Retry</Trans>
        </Button>
      </div>
    </section>
  );
}
