import { fireEvent, render, screen } from "@testing-library/react";
import type { ComponentProps, ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  usePnrrComparisonModel,
  usePnrrBeneficiaryPage,
  usePnrrFilterFacets,
  usePnrrMapModel,
  usePnrrProjectPage,
  usePnrrServerOverview,
} from "../hooks/usePnrrData";
import { usePnrrLiveStatus } from "../hooks/use-pnrr-live-data";
import { usePnrrFilterState } from "../hooks/usePnrrFilterState";
import { computeAggregates } from "../lib/data-transform";
import {
  FIXTURE_EXCHANGE_RATES,
  FIXTURE_RELEASE_ID,
  makeFixtureRelease,
} from "../lib/pnrr-api-snapshot.fixture";
import { usePnrrDashboardReleaseId } from "../lib/pnrr-release-context";
import { PnrrDashboard } from "./PnrrDashboard";
import type { PnrrInfoSheet } from "./filters/PnrrInfoSheet";
import type {
  PnrrServerOverview,
  PnrrWorkerProjectPage,
} from "../workers/pnrr-worker-types";
import type { PnrrLiveRelease } from "@/schemas/pnrr-live";
import { ApiAuthRequiredError } from "@/lib/api/auth-required";
import type { AuthContextValue } from "@/lib/auth/auth-store";

// The visitor, for the paging rule (owner, 1 December 2026): no provider
// (null) reads on as before.
const auth = vi.hoisted(() => ({ value: null as AuthContextValue | null }));
vi.mock("@/lib/auth", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/auth")>()),
  useOptionalAuth: () => auth.value,
  AuthSignInButton: ({ children }: { readonly children: ReactNode }) => (
    <>{children}</>
  ),
}));
const visitor = (isLoaded: boolean, isSignedIn: boolean): AuthContextValue => ({
  isEnabled: true,
  isLoaded,
  isSignedIn,
  user: isSignedIn ? { id: "u1" } : null,
  signOut: async () => {},
});

vi.mock("../hooks/usePnrrData", () => ({
  usePnrrServerOverview: vi.fn(),
  usePnrrProjectPage: vi.fn(),
  usePnrrBeneficiaryPage: vi.fn(),
  usePnrrComparisonModel: vi.fn(),
  usePnrrMapModel: vi.fn(),
  usePnrrFilterFacets: vi.fn(),
}));

vi.mock("../hooks/use-pnrr-live-data", () => ({
  usePnrrLiveStatus: vi.fn(),
  getPnrrFactReleaseId: (release: PnrrLiveRelease | null | undefined) =>
    release?.state === "abstained" ? undefined : release?.releaseId,
}));

vi.mock("../hooks/usePnrrFilterState", () => ({
  usePnrrFilterState: vi.fn(),
}));

vi.mock("@tanstack/react-router", () => ({
  Link: ({
    children,
    to,
    className,
  }: {
    readonly children: ReactNode;
    readonly to: string;
    readonly className?: string;
  }) => (
    <a href={to} className={className}>
      {children}
    </a>
  ),
}));

vi.mock("./PnrrHeader", () => ({
  PnrrHeader: ({
    actions,
    isLoading,
    projectsCount,
    totalValue,
    totalValueCurrency,
    totalValueLabel,
    beneficiaryNamesByCui,
    uatLabelsBySiruta,
    releaseId,
    snapshotDate,
  }: {
    readonly actions: ReactNode;
    readonly isLoading: boolean;
    readonly projectsCount: number;
    readonly totalValue: number;
    readonly totalValueCurrency: string;
    readonly totalValueLabel?: ReactNode;
    readonly beneficiaryNamesByCui?: ReadonlyMap<string, string>;
    readonly uatLabelsBySiruta?: ReadonlyMap<string, string>;
    readonly releaseId?: string | null;
    readonly snapshotDate?: string | null;
  }) => (
    <header
      data-testid="pnrr-header"
      data-loading={String(isLoading)}
      data-snapshot-date={snapshotDate}
    >
      <span data-testid="pnrr-header-release">{releaseId}</span>
      <span data-testid="pnrr-header-labels">
        {JSON.stringify([
          [...(uatLabelsBySiruta ?? [])],
          [...(beneficiaryNamesByCui ?? [])],
        ])}
      </span>
      <span data-testid="pnrr-header-projects">{projectsCount}</span>
      <span data-testid="pnrr-header-total" data-unit={totalValueCurrency}>{totalValue}</span>
      <span data-testid="pnrr-header-total-label">{totalValueLabel}</span>
      {actions}
    </header>
  ),
}));

vi.mock("./PnrrSkeleton", () => ({
  PnrrContentSkeleton: () => <div data-testid="pnrr-content-skeleton" />,
}));

function ReleaseProbe({ testId }: { readonly testId: string }) {
  return <div data-testid={testId}>{usePnrrDashboardReleaseId()}</div>;
}

vi.mock("./tabs/PnrrOverview", () => ({
  PnrrOverview: ({
    overview, officialReceivedTotalEur, officialPaidTotalEur, release,
  }: {
    readonly overview?: object | null;
    readonly officialReceivedTotalEur?: number | null;
    readonly officialPaidTotalEur?: number | null;
    readonly release?: PnrrLiveRelease | null;
  }) => (
    <div
      data-testid="pnrr-overview"
      data-has-overview={String(overview != null)}
      data-receipts={officialReceivedTotalEur}
      data-payments={officialPaidTotalEur}
      data-release={release?.releaseId}
    >
      <ReleaseProbe testId="pnrr-overview-release" />
    </div>
  ),
}));

vi.mock("./tabs/PnrrProjectsView", () => ({
  PnrrProjectsView: ({
    page,
    isPageStatePending,
    gate,
    isPageHeld,
  }: {
    readonly page: PnrrWorkerProjectPage;
    readonly isPageStatePending?: boolean;
    readonly gate?: string;
    readonly isPageHeld?: boolean;
  }) => (
    <div
      data-testid="pnrr-projects"
      data-pending={String(isPageStatePending)}
      data-gate={gate}
      data-held={String(isPageHeld)}
    >
      {page.totalCount}
    </div>
  ),
}));

vi.mock("./tabs/PnrrComparisonsView", () => ({
  PnrrComparisonsView: ({ gate, isPageHeld }: { readonly gate?: string; readonly isPageHeld?: boolean }) => (
    <div data-testid="pnrr-anomalies" data-gate={gate} data-held={String(isPageHeld)} />
  ),
}));

vi.mock("./tabs/PnrrBeneficiariesView", () => ({
  PnrrBeneficiariesView: () => <div data-testid="pnrr-beneficiaries" />,
}));

vi.mock("./PnrrMapView", () => ({
  PnrrMapView: () => <div data-testid="pnrr-map" />,
}));

vi.mock("./filters/PnrrFilterSheet", () => ({
  PnrrFilterSheet: () => null,
  PnrrFilterTriggerButton: ({ onClick }: { readonly onClick: () => void }) => (
    <button type="button" onClick={onClick}>
      Filters
    </button>
  ),
}));

vi.mock("./filters/PnrrInfoSheet", () => ({
  PnrrInfoSheet: (props: Pick<ComponentProps<typeof PnrrInfoSheet>, "totals" | "list">) => (
    <div data-testid="pnrr-help">{JSON.stringify([props.totals, props.list])}</div>
  ),
}));

vi.mock("./table/PnrrExportButton", () => ({
  PnrrExportButton: ({ releaseId }: { readonly releaseId?: string | null }) => (
    <span data-testid="pnrr-export-release">{releaseId}</span>
  ),
}));

function makeFilterState(
  overrides: Partial<ReturnType<typeof usePnrrFilterState>> = {},
): ReturnType<typeof usePnrrFilterState> {
  return {
    search: {
      view: "overview",
      page: 1,
      pageSize: 25,
      sortBy: "value",
      sortOrder: "desc",
      beneficiarySortBy: "value",
      beneficiarySortOrder: "desc",
      beneficiaryPage: 1,
      excludeMicro: false,
      granularity: "county",
      includeNational: true,
    },
    setView: vi.fn(),
    showBeneficiaryProjects: vi.fn(),
    showUatView: vi.fn(),
    setSearch: vi.fn(),
    setBeneficiarySearch: vi.fn(),
    setBeneficiaryCui: vi.fn(),
    setUatFilter: vi.fn(),
    setUatFilters: vi.fn(),
    setComponents: vi.fn(),
    setCounties: vi.fn(),
    setFundingSources: vi.fn(),
    setMeasures: vi.fn(),
    setCris: vi.fn(),
    setProgressCategories: vi.fn(),
    setExcludeMicro: vi.fn(),
    setComparisons: vi.fn(),
    setGranularity: vi.fn(),
    setEntityTypes: vi.fn(),
    setBeneficiaryTypes: vi.fn(),
    setIncludeNational: vi.fn(),
    setSorting: vi.fn(),
    setBeneficiarySorting: vi.fn(),
    setCurrency: vi.fn(),
    setPagination: vi.fn(),
    setBeneficiaryPagination: vi.fn(),
    setMapView: vi.fn(),
    openProjectPanel: vi.fn(),
    openBeneficiaryPanel: vi.fn(),
    openMapCountyPanel: vi.fn(),
    openMapUatPanel: vi.fn(),
    closePanel: vi.fn(),
    closeProjectPanel: vi.fn(),
    clearFilters: vi.fn(),
    ...overrides,
  };
}

function withView(view: "overview" | "projects" | "map" | "beneficiaries" | "anomalies") {
  return makeFilterState({ search: { ...makeFilterState().search, view } });
}

function makeServerOverview(
  overrides: Partial<PnrrServerOverview> = {},
  metaOverrides: Partial<PnrrServerOverview["meta"]> = {},
): PnrrServerOverview {
  const aggregates = computeAggregates([]);
  const emptyHistogramMetric = {
    data: [],
    countCoveragePercent: 0,
    valueCoveragePercent: 0,
    validCount: 0,
    validValue: 0,
    totalRecordCount: 0,
    totalValue: 0,
  };

  return {
    fileSetId: FIXTURE_RELEASE_ID,
    overview: {
      aggregates: { ...aggregates, projectCount: 7, rawTotalValue: 700 },
      topComponents: [],
      topCounties: [],
      topBeneficiaries: [],
      beneficiaryRankingSource: "listed-project-value",
      beneficiaryRankingScope: "filtered",
      projectPreviewRows: [],
      emblematicProjectRows: [],
      histogram: {
        tech: emptyHistogramMetric,
        fin: emptyHistogramMetric,
        gap: emptyHistogramMetric,
      },
    },
    meta: {
      projectCount: 7,
      projectRecordCount: 9,
      beneficiaryPaymentCount: 0,
      officialAllocatedTotalEur: null,
      officialPaidTotalEur: null,
      exchangeRates: FIXTURE_EXCHANGE_RATES,
      paidBeneficiaryCount: null,
      paymentCapability: "legacy_unversioned",
      indicatorCapability: "legacy_unversioned",
      ...metaOverrides,
    },
    labels: { uats: [], beneficiaries: [] },
    ...overrides,
  };
}

type QueryMock = {
  readonly data?: unknown;
  readonly error?: Error | null;
  readonly isLoading?: boolean;
  readonly isPlaceholderData?: boolean;
  readonly refetch?: () => void;
};

function queryResult(result: QueryMock = {}) {
  return {
    data: undefined,
    error: null,
    isError: Boolean(result.error),
    isLoading: false,
    isRefetching: false,
    isPlaceholderData: false,
    refetch: vi.fn(),
    ...result,
  } as never;
}

function mockStatus(
  release: PnrrLiveRelease | null = makeFixtureRelease(),
  result: QueryMock = {},
) {
  vi.mocked(usePnrrLiveStatus).mockReturnValue(
    queryResult({
      data: release ? { pnrrCurrentRelease: release, pnrrCapabilities: [] } : undefined,
      ...result,
    }),
  );
}

const lastEnabled = (hook: (...args: never[]) => unknown) =>
  (vi.mocked(hook).mock.lastCall as unknown as readonly unknown[] | undefined)
    ?.find((arg): arg is { enabled: boolean } =>
      typeof arg === "object" && arg !== null && "enabled" in arg,
    )?.enabled;

describe("PnrrDashboard", () => {
  beforeEach(() => {
    for (const hook of [
      usePnrrServerOverview,
      usePnrrProjectPage,
      usePnrrBeneficiaryPage,
      usePnrrComparisonModel,
      usePnrrMapModel,
      usePnrrFilterFacets,
    ]) {
      vi.mocked(hook).mockReset();
      vi.mocked(hook).mockReturnValue(queryResult());
    }
    mockStatus();
    vi.mocked(usePnrrFilterState).mockReturnValue(makeFilterState());
    auth.value = null;
  });

  it("renders the server overview and pins the page to the active release", () => {
    vi.mocked(usePnrrServerOverview).mockReturnValue(
      queryResult({ data: makeServerOverview() }),
    );

    render(<PnrrDashboard />);

    expect(screen.getByTestId("pnrr-header-projects")).toHaveTextContent("7");
    expect(screen.getByTestId("pnrr-header-total")).toHaveTextContent("140");
    expect(screen.getByTestId("pnrr-overview")).toHaveAttribute(
      "data-has-overview",
      "true",
    );
    // One release for the header badge, the export and every panel.
    expect(screen.getByTestId("pnrr-header-release")).toHaveTextContent(
      FIXTURE_RELEASE_ID,
    );
    expect(screen.getByTestId("pnrr-export-release")).toHaveTextContent(
      FIXTURE_RELEASE_ID,
    );
    expect(screen.getByTestId("pnrr-overview-release")).toHaveTextContent(
      FIXTURE_RELEASE_ID,
    );
  });

  it("shows the MIPE date in the header without a separate source date row", () => {
    vi.mocked(usePnrrServerOverview).mockReturnValue(
      queryResult({ data: makeServerOverview() }),
    );

    render(<PnrrDashboard />);

    expect(screen.getByTestId("pnrr-header")).toHaveAttribute(
      "data-snapshot-date",
      expect.stringContaining("2026-10-15"),
    );
    expect(screen.queryByText("ORDS payments capture")).not.toBeInTheDocument();
  });

  it("reads only the open tab's part, and the overview for the header", async () => {
    vi.mocked(usePnrrFilterState).mockReturnValue(withView("projects"));
    vi.mocked(usePnrrProjectPage).mockReturnValue(
      queryResult({
        data: {
          rows: [],
          totalCount: 12,
          page: 1,
          pageSize: 25,
          totalPages: 1,
          sortBy: "value",
          sortOrder: "desc",
        },
        isPlaceholderData: true,
      }),
    );

    render(<PnrrDashboard />);

    expect(lastEnabled(usePnrrServerOverview)).toBe(true);
    expect(lastEnabled(usePnrrProjectPage)).toBe(true);
    expect(lastEnabled(usePnrrBeneficiaryPage)).toBe(false);
    expect(lastEnabled(usePnrrComparisonModel)).toBe(false);
    expect(lastEnabled(usePnrrMapModel)).toBe(false);
    expect(lastEnabled(usePnrrFilterFacets)).toBe(false);
    expect(await screen.findByTestId("pnrr-projects")).toHaveTextContent("12");
    expect(await screen.findByTestId("pnrr-projects")).toHaveAttribute(
      "data-pending",
      "true",
    );
  });

  it.each(["map", "beneficiaries", "anomalies"] as const)(
    "renders the %s tab from its own part",
    async (view) => {
      vi.mocked(usePnrrFilterState).mockReturnValue(withView(view));
      const part =
        view === "map"
          ? usePnrrMapModel
          : view === "beneficiaries"
            ? usePnrrBeneficiaryPage
            : usePnrrComparisonModel;
      vi.mocked(part).mockReturnValue(
        queryResult({
          data:
            view === "map"
              ? { mapModel: {} }
              : view === "beneficiaries"
                ? { rows: [] }
                : { page: { rows: [], totalCount: 0 } },
        }),
      );

      render(<PnrrDashboard />);

      expect(lastEnabled(part)).toBe(true);
      expect(await screen.findByTestId(`pnrr-${view}`)).toBeInTheDocument();
    },
  );

  it("reads the filter options once the filter sheet opens", () => {
    vi.mocked(usePnrrServerOverview).mockReturnValue(
      queryResult({ data: makeServerOverview() }),
    );

    render(<PnrrDashboard />);
    expect(lastEnabled(usePnrrFilterFacets)).toBe(false);

    fireEvent.click(screen.getByRole("button", { name: "Filters" }));

    expect(lastEnabled(usePnrrFilterFacets)).toBe(true);
    expect(screen.getByTestId("pnrr-overview")).toHaveAttribute(
      "data-has-overview",
      "true",
    );
  });

  it("shows the overview without a banner when payment data is unavailable", () => {
    vi.mocked(usePnrrServerOverview).mockReturnValue(
      queryResult({
        data: makeServerOverview({}, { paymentCapability: "degraded" }),
      }),
    );

    render(<PnrrDashboard />);

    expect(screen.getByTestId("pnrr-overview")).toHaveAttribute(
      "data-has-overview",
      "true",
    );
    expect(
      screen.queryByText(/partial pnrr data availability/i),
    ).not.toBeInTheDocument();
  });

  it.each([
    [undefined, "EUR", 2000, /project amounts are converted|valorile proiectelor sunt convertite/i],
    ["RON", "RON", 10000, /national totals are converted|totalurile naționale sunt convertite/i],
    ["USD", "USD", 2500, /4[.,]0000 lei/],
  ] as const)("aligns the header and currency note for %s", (choice, unit, value, note) => {
    vi.mocked(usePnrrFilterState).mockReturnValue(
      makeFilterState({ search: { ...makeFilterState().search, currency: choice } }),
    );
    vi.mocked(usePnrrServerOverview).mockReturnValue(
      queryResult({ data: makeServerOverview({}, { officialAllocatedTotalEur: 2000 }) }),
    );

    render(<PnrrDashboard />);

    const total = screen.getByTestId("pnrr-header-total");
    expect(total).toHaveAttribute("data-unit", unit);
    expect(Number(total.textContent)).toBeCloseTo(value);
    expect(screen.getByText(note)).toBeInTheDocument();
  });

  it.each(["EUR", "RON", "USD"] as const)("keeps the source currencies and says nothing about a rate when there is none (%s)", (choice) => {
    const show = (components: string[] | undefined) => {
      vi.mocked(usePnrrFilterState).mockReturnValue(
        makeFilterState({ search: { ...makeFilterState().search, components, currency: choice } }),
      );
      return render(<PnrrDashboard />);
    };
    vi.mocked(usePnrrServerOverview).mockReturnValue(
      queryResult({ data: makeServerOverview({}, { officialAllocatedTotalEur: 2000, exchangeRates: null }) }),
    );

    const national = show(undefined);
    expect(screen.getByTestId("pnrr-header-total")).toHaveTextContent(/^2000$/);
    expect(screen.getByTestId("pnrr-header-total")).toHaveAttribute("data-unit", "EUR");
    expect(screen.queryByText(/average rate/i)).not.toBeInTheDocument();
    national.unmount();

    show(["C9"]);
    expect(screen.getByTestId("pnrr-header-total")).toHaveTextContent(/^700$/);
    expect(screen.getByTestId("pnrr-header-total")).toHaveAttribute("data-unit", "RON");
  });

  it("holds a tab until the overview has brought the rates, and shows it if the overview fails", async () => {
    vi.mocked(usePnrrFilterState).mockReturnValue(withView("map"));
    vi.mocked(usePnrrMapModel).mockReturnValue(queryResult({ data: { mapModel: {} } }));
    vi.mocked(usePnrrServerOverview).mockReturnValue(queryResult({ isLoading: true }));

    const { rerender } = render(<PnrrDashboard />);
    expect(screen.getByTestId("pnrr-content-skeleton")).toBeInTheDocument();

    vi.mocked(usePnrrServerOverview).mockReturnValue(queryResult({ error: new Error("down") }));
    rerender(<PnrrDashboard />);
    expect(await screen.findByTestId("pnrr-map")).toBeInTheDocument();
  });

  it.each(["projects", "map", "beneficiaries", "anomalies"] as const)(
    "explains the contract counted once at the bottom of the %s tab, only while it applies",
    async (view) => {
      vi.mocked(usePnrrFilterState).mockReturnValue(withView(view));
      const answer = queryResult({ data: { mapModel: {}, rows: [], totalCount: 0, page: {} } });
      for (const hook of [usePnrrProjectPage, usePnrrMapModel, usePnrrBeneficiaryPage, usePnrrComparisonModel]) {
        vi.mocked(hook).mockReturnValue(answer);
      }
      const show = (repeatedContract: PnrrServerOverview["overview"]["aggregates"]["repeatedContract"]) => {
        const summary = makeServerOverview();
        const aggregates = { ...summary.overview.aggregates, repeatedContract };
        vi.mocked(usePnrrServerOverview).mockReturnValue(
          queryResult({ data: { ...summary, overview: { ...summary.overview, aggregates } } }),
        );
        return render(<PnrrDashboard />);
      };

      const applies = show({
        engagementId: "3239556054",
        projectId: "key:project-a7",
        totalValueRon: 7_064_254_626.16,
        vatValueRon: 1_119_214_525.65,
        countedRon: 5_323_694_540.96,
        leftOutRon: 2_026_586_800,
      });
      fireEvent.click(screen.getByRole("button", { name: /Project data details|What changed/ }));
      expect(screen.getByRole("heading", { name: "One contract counted once" })).toBeInTheDocument();

      // While the tab loads and after it failed, the totals above it still leave the contract out.
      for (const state of [{ isLoading: true }, { error: new Error("down") }]) {
        for (const hook of [usePnrrProjectPage, usePnrrMapModel, usePnrrBeneficiaryPage, usePnrrComparisonModel]) {
          vi.mocked(hook).mockReturnValue(queryResult(state));
        }
        applies.rerender(<PnrrDashboard />);
        expect(screen.getByRole("heading", { name: "One contract counted once" })).toBeInTheDocument();
      }
      applies.unmount();

      show(null);
      expect(screen.queryByRole("button", { name: /Project data details|What changed/ })).not.toBeInTheDocument();
    },
  );

  it("converts filtered RON funding without using the national allocation", () => {
    vi.mocked(usePnrrFilterState).mockReturnValue(
      makeFilterState({ search: { ...makeFilterState().search, components: ["C9"], currency: "EUR" } }),
    );
    vi.mocked(usePnrrServerOverview).mockReturnValue(
      queryResult({ data: makeServerOverview({}, { officialAllocatedTotalEur: 2000 }) }),
    );

    render(<PnrrDashboard />);

    expect(screen.getByTestId("pnrr-header-total")).toHaveTextContent("140");
    expect(screen.getByTestId("pnrr-header-total")).toHaveAttribute("data-unit", "EUR");
  });

  it("uses the publisher-reported allocation in the unfiltered header", () => {
    vi.mocked(usePnrrServerOverview).mockReturnValue(
      queryResult({
        data: makeServerOverview({ fileSetId: FIXTURE_RELEASE_ID }, {
          officialAllocatedTotalEur: 2_000,
          officialReceivedTotalEur: 1_000,
          officialPaidTotalEur: 1_500,
        }),
      }),
    );

    render(<PnrrDashboard />);

    const overview = screen.getByTestId("pnrr-overview");
    expect(overview).toHaveAttribute("data-receipts", "1000");
    expect(overview).toHaveAttribute("data-payments", "1500");
    expect(overview).toHaveAttribute("data-release", FIXTURE_RELEASE_ID);
    expect(screen.getByTestId("pnrr-header-total")).toHaveTextContent("2000");
    expect(screen.getByTestId("pnrr-header-total-label")).toHaveTextContent(
      /alocat total|total allocated/,
    );
  });

  it("keeps the header loading, without figures, until the overview arrives", () => {
    vi.mocked(usePnrrServerOverview).mockReturnValue(
      queryResult({ isLoading: true }),
    );

    render(<PnrrDashboard />);

    expect(screen.getByTestId("pnrr-header")).toHaveAttribute(
      "data-loading",
      "true",
    );
    expect(screen.getByTestId("pnrr-content-skeleton")).toBeInTheDocument();
    expect(screen.queryByTestId("pnrr-overview")).not.toBeInTheDocument();
  });

  it("names active UAT and beneficiary filters from the server overview", () => {
    vi.mocked(usePnrrServerOverview).mockReturnValue(
      queryResult({
        data: makeServerOverview({
          labels: {
            uats: [{ siruta: "179132", label: "București" }],
            beneficiaries: [{ cui: "4267117", name: "Municipiul București" }],
          },
        }),
      }),
    );

    render(<PnrrDashboard />);

    expect(screen.getByTestId("pnrr-header-labels")).toHaveTextContent(
      JSON.stringify([
        [["179132", "București"]],
        [["4267117", "Municipiul București"]],
      ]),
    );
  });

  it("shows a retryable error state when the overview fails to load", () => {
    const refetch = vi.fn();
    vi.mocked(usePnrrServerOverview).mockReturnValue(
      queryResult({
        error: new Error("Failed to load the PNRR overview: 502"),
        refetch,
      }),
    );

    render(<PnrrDashboard />);

    expect(screen.queryByTestId("pnrr-content-skeleton")).not.toBeInTheDocument();
    expect(screen.getByText("Could not load PNRR data")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Retry/i }));
    expect(refetch).toHaveBeenCalledTimes(1);
  });

  it("re-reads the release when it could not be read", () => {
    const refetch = vi.fn();
    mockStatus(null, { error: new Error("GraphQL request failed"), refetch });

    render(<PnrrDashboard />);

    expect(screen.getByText("Could not load PNRR data")).toBeInTheDocument();
    expect(screen.getByTestId("pnrr-header-release")).toBeEmptyDOMElement();
    fireEvent.click(screen.getByRole("button", { name: /Retry/i }));
    expect(refetch).toHaveBeenCalledTimes(1);
  });

  it("says what the release withholds instead of showing figures for an abstained release", () => {
    mockStatus(
      makeFixtureRelease(FIXTURE_RELEASE_ID, {
        state: "abstained",
        limitation: "This release withholds every PNRR fact.",
      }),
    );

    render(<PnrrDashboard />);

    expect(screen.getByText("Could not load PNRR data")).toBeInTheDocument();
    expect(
      screen.getByText("This release withholds every PNRR fact."),
    ).toBeInTheDocument();
    // No release id reaches the reads, so none of them can ask for facts.
    expect(screen.getByTestId("pnrr-header-release")).toBeEmptyDOMElement();
    expect(screen.queryByTestId("pnrr-overview")).not.toBeInTheDocument();
  });

  // With the default `networkMode: 'online'`, an offline browser parks the
  // query at `fetchStatus: 'paused'`: not loading, not errored, and with no
  // data. Rendering must not fall through to the data branch.
  it.each(["overview", "projects"] as const)(
    "renders a retryable state instead of crashing on the %s tab while paused offline",
    (view) => {
      vi.mocked(usePnrrFilterState).mockReturnValue(withView(view));

      expect(() => render(<PnrrDashboard />)).not.toThrow();

      expect(screen.queryByTestId(`pnrr-${view}`)).not.toBeInTheDocument();
      expect(screen.getByText("Could not load PNRR data")).toBeInTheDocument();
    },
  );

  describe("past the first page (owner, 1 December 2026)", () => {
    const projectsOnPage = (page: number) =>
      makeFilterState({
        search: { ...makeFilterState().search, view: "projects", page },
      });
    const threePages = () =>
      queryResult({
        data: {
          rows: [],
          totalCount: 60,
          page: 1,
          pageSize: 25,
          totalPages: 3,
          sortBy: "value",
          sortOrder: "desc",
        },
      });
    const readPage = () =>
      (
        vi.mocked(usePnrrProjectPage).mock.lastCall as unknown as readonly [
          { readonly page?: number },
        ]
      )[0].page;

    it("reads page 1 for an anonymous visitor whose address asks for page 3, and gates the pager", async () => {
      auth.value = visitor(true, false);
      vi.mocked(usePnrrFilterState).mockReturnValue(projectsOnPage(3));
      vi.mocked(usePnrrProjectPage).mockReturnValue(threePages());

      render(<PnrrDashboard />);

      expect(readPage()).toBe(1);
      expect(await screen.findByTestId("pnrr-projects")).toHaveAttribute("data-gate", "sign-in");
      expect(await screen.findByTestId("pnrr-projects")).toHaveAttribute("data-held", "true");
    });

    it("reads page 1, the pager held, until the visitor is known", async () => {
      auth.value = visitor(false, false);
      vi.mocked(usePnrrFilterState).mockReturnValue(projectsOnPage(3));
      vi.mocked(usePnrrProjectPage).mockReturnValue(threePages());

      render(<PnrrDashboard />);

      expect(readPage()).toBe(1);
      expect(await screen.findByTestId("pnrr-projects")).toHaveAttribute("data-gate", "pending");
    });

    it("reads the page asked for once the visitor is signed in", async () => {
      auth.value = visitor(true, true);
      vi.mocked(usePnrrFilterState).mockReturnValue(projectsOnPage(3));
      vi.mocked(usePnrrProjectPage).mockReturnValue(threePages());

      render(<PnrrDashboard />);

      expect(readPage()).toBe(3);
      expect(await screen.findByTestId("pnrr-projects")).toHaveAttribute("data-gate", "open");
      expect(await screen.findByTestId("pnrr-projects")).toHaveAttribute("data-held", "false");
    });

    it.each([
      ["anonymous", visitor(true, false), 1, "sign-in", "true"],
      ["not known yet", visitor(false, false), 1, "pending", "true"],
      ["signed in", visitor(true, true), 3, "open", "false"],
    ] as const)("holds the projects worth checking to the same rule: visitor %s", async (_who, value, page, gate, held) => {
      auth.value = value;
      const state = projectsOnPage(3);
      vi.mocked(usePnrrFilterState).mockReturnValue({ ...state, search: { ...state.search, view: "anomalies" } });
      vi.mocked(usePnrrComparisonModel).mockReturnValue(queryResult({ data: { page: { page: 1, totalPages: 3 } } }));

      render(<PnrrDashboard />);

      expect((vi.mocked(usePnrrComparisonModel).mock.lastCall as unknown as readonly [{ readonly page?: number }])[0].page).toBe(page);
      expect(await screen.findByTestId("pnrr-anomalies")).toHaveAttribute("data-gate", gate);
      expect(await screen.findByTestId("pnrr-anomalies")).toHaveAttribute("data-held", held);
    });

    it("shows the sign-in control, not a failure to retry, for a later page the server refused", () => {
      auth.value = visitor(true, true);
      vi.mocked(usePnrrFilterState).mockReturnValue(projectsOnPage(3));
      vi.mocked(usePnrrProjectPage).mockReturnValue(
        queryResult({ error: new ApiAuthRequiredError() }),
      );

      render(<PnrrDashboard />);

      expect(screen.queryByText("Could not load PNRR data")).not.toBeInTheDocument();
      expect(
        screen.getByRole("button", {
          name: "Autentifică-te din nou pentru a vedea mai mult",
        }),
      ).toBeInTheDocument();
    });
  });
});
