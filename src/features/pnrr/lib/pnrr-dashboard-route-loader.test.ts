import { QueryClient } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { graphqlQuery } from "@/lib/graphql/graphql-client";
import type { PnrrServerOverview } from "../workers/pnrr-worker-types";
import { FIXTURE_RELEASE_ID, makeFixtureRelease } from "./pnrr-api-snapshot.fixture";
import { loadPnrrDashboardRoute } from "./pnrr-dashboard-route-loader";
import {
  buildPnrrOverviewSearchKey,
  pnrrOverviewQueryKey,
} from "./pnrr-overview-request";

// The request: the 503 mark (`markResponseDegraded`) runs as on the server, against this status setter.
const setResponseStatus = vi.hoisted(() => vi.fn());
vi.mock("@tanstack/react-start/server", () => ({ setResponseStatus }));

vi.mock("@/lib/graphql/graphql-client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/graphql/graphql-client")>()),
  graphqlQuery: vi.fn(),
}));

const release = makeFixtureRelease(FIXTURE_RELEASE_ID);
const money = (amount: string | null) => ({
  factType: "fixture",
  amount,
  currency: "EUR",
  aggregationState: "reported",
  coveredCount: 1,
  totalCount: 1,
});
const liveOverview = {
  meta: {
    state: "degraded",
    reasonCodes: [],
    caveats: [],
    provenance: [],
    coverage: [],
    release,
  },
  program: {
    snapshotDate: "2026-10-15",
    projectCount: 21710,
    allocationEur: money("21410527592.99"),
    receivedEur: money("10100000000.00"),
    paidEur: money(null),
  },
  beneficiaryPayments: {
    count: null,
    netRon: { ...money(null), currency: "RON" },
    grossRon: { ...money(null), currency: "RON" },
    reversalRon: { ...money(null), currency: "RON" },
    firstDate: null,
    lastDate: null,
  },
  commitments: {
    count: null,
    additiveCount: null,
    unresolvedCount: null,
    additiveRon: { ...money(null), currency: "RON" },
  },
  delivery: {
    observedCount: 24891,
    completedCount: 3000,
    overHundredCount: 12,
    missingFinancialProgressCount: 40,
    missingPhysicalProgressCount: 41,
  },
};

const serverOverview = (fileSetId: string) =>
  ({ fileSetId, overview: {}, meta: {}, labels: { uats: [], beneficiaries: [] } }) as unknown as PnrrServerOverview;

const unread = () => {
  throw new Error("API down");
};

function answerGraphql({
  currentRelease = () => release,
  totals = () => liveOverview,
}: {
  readonly currentRelease?: () => unknown;
  readonly totals?: () => unknown;
} = {}) {
  vi.mocked(graphqlQuery).mockImplementation((async (
    _query: string,
    _variables?: Record<string, unknown>,
    options?: { readonly operationName?: string },
  ) => {
    switch (options?.operationName) {
      case "PnrrRelease":
        return { pnrrCurrentRelease: currentRelease() };
      case "PnrrCapabilities":
        return { pnrrCapabilities: [] };
      case "PnrrOverview":
        return { pnrrOverview: totals() };
      default:
        throw new Error(`unexpected operation ${options?.operationName}`);
    }
  }) as typeof graphqlQuery);
}

beforeEach(() => {
  setResponseStatus.mockReset();
  vi.mocked(graphqlQuery).mockReset();
  answerGraphql();
  vi.stubGlobal(
    "fetch",
    vi.fn(() => {
      throw new Error("the route loader must not fetch any file");
    }),
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("loadPnrrDashboardRoute", () => {
  it("seeds the server-built overview under the release it was built from", async () => {
    const queryClient = new QueryClient();
    const search = { counties: ["Cluj"] };
    const readOverview = vi.fn(async () => serverOverview(FIXTURE_RELEASE_ID));

    const data = await loadPnrrDashboardRoute({
      queryClient,
      search,
      includeOverview: true,
      blockForSsr: true,
      readOverview,
    });

    expect(readOverview).toHaveBeenCalledWith({
      search,
      releaseId: FIXTURE_RELEASE_ID,
    });
    expect(data).toMatchObject({
      seeded: true,
      head: { releaseId: FIXTURE_RELEASE_ID, reportedProjectCount: 21710 },
    });
    expect(
      queryClient.getQueryData(
        pnrrOverviewQueryKey(FIXTURE_RELEASE_ID, buildPnrrOverviewSearchKey(search)),
      ),
    ).toEqual(serverOverview(FIXTURE_RELEASE_ID));
    // Release metadata and publisher totals only: no project page, no file.
    expect(
      vi.mocked(graphqlQuery).mock.calls.map(([, , options]) => options?.operationName),
    ).toEqual(["PnrrRelease", "PnrrCapabilities", "PnrrOverview"]);
    expect(globalThis.fetch).not.toHaveBeenCalled();
    // A complete page: the response keeps its 200.
    expect(setResponseStatus).not.toHaveBeenCalled();
  });

  it("answers 503, and leaves the overview to the page, when the model is not in memory", async () => {
    const queryClient = new QueryClient();

    const data = await loadPnrrDashboardRoute({
      queryClient,
      search: {},
      includeOverview: true,
      blockForSsr: true,
      readOverview: async () => null,
    });

    expect(setResponseStatus).toHaveBeenCalledExactlyOnceWith(503);
    // The head keeps the release's facts: only the status says the page is not whole.
    expect(data).toMatchObject({
      seeded: false,
      head: { releaseId: FIXTURE_RELEASE_ID, reportedProjectCount: 21710 },
    });
    expect(
      queryClient.getQueryData(pnrrOverviewQueryKey(FIXTURE_RELEASE_ID, "{}")),
    ).toBeUndefined();
  });

  it("answers 503 when the overview cannot be built", async () => {
    const data = await loadPnrrDashboardRoute({
      queryClient: new QueryClient(),
      search: {},
      includeOverview: true,
      blockForSsr: true,
      readOverview: unread,
    });

    expect(setResponseStatus).toHaveBeenCalledExactlyOnceWith(503);
    expect(data.seeded).toBe(false);
  });

  it("never seeds an overview built from another release", async () => {
    const queryClient = new QueryClient();

    const data = await loadPnrrDashboardRoute({
      queryClient,
      search: {},
      includeOverview: true,
      blockForSsr: true,
      readOverview: async () => serverOverview("another-release"),
    });

    expect(setResponseStatus).toHaveBeenCalledExactlyOnceWith(503);
    expect(data.seeded).toBe(false);
    expect(queryClient.getQueryCache().findAll({ queryKey: ["pnrr-overview"] })).toHaveLength(0);
  });

  it("answers 503 when the release cannot be read, and asks for no overview", async () => {
    answerGraphql({ currentRelease: unread });
    const readOverview = vi.fn(async () => serverOverview(FIXTURE_RELEASE_ID));

    const data = await loadPnrrDashboardRoute({
      queryClient: new QueryClient(),
      search: {},
      includeOverview: true,
      blockForSsr: true,
      readOverview,
    });

    expect(setResponseStatus).toHaveBeenCalledExactlyOnceWith(503);
    expect(data).toEqual({ seeded: false, head: null, retryAfterSeconds: 30 });
    expect(readOverview).not.toHaveBeenCalled();
  });

  it("keeps the 200, uncached, when only the release's totals cannot be read: the page has its figures", async () => {
    answerGraphql({ totals: unread });
    const queryClient = new QueryClient();

    const data = await loadPnrrDashboardRoute({
      queryClient,
      search: {},
      includeOverview: true,
      blockForSsr: true,
      readOverview: async () => serverOverview(FIXTURE_RELEASE_ID),
    });

    expect(setResponseStatus).not.toHaveBeenCalled();
    expect(data.seeded).toBe(false);
    expect(
      queryClient.getQueryData(pnrrOverviewQueryKey(FIXTURE_RELEASE_ID, "{}")),
    ).toEqual(serverOverview(FIXTURE_RELEASE_ID));
  });

  it("answers 503, marked once, when neither the totals nor the overview can be read", async () => {
    answerGraphql({ totals: unread });

    const data = await loadPnrrDashboardRoute({
      queryClient: new QueryClient(),
      search: {},
      includeOverview: true,
      blockForSsr: true,
      readOverview: async () => null,
    });

    expect(setResponseStatus).toHaveBeenCalledExactlyOnceWith(503);
    expect(data).toMatchObject({ seeded: false, head: { releaseId: FIXTURE_RELEASE_ID } });
  });

  it("keeps the 200 of a withheld release: a complete answer", async () => {
    answerGraphql({
      currentRelease: () => ({ ...release, state: "abstained" }),
    });
    const readOverview = vi.fn(async () => null);

    const data = await loadPnrrDashboardRoute({
      queryClient: new QueryClient(),
      search: {},
      includeOverview: true,
      blockForSsr: true,
      readOverview,
    });

    expect(setResponseStatus).not.toHaveBeenCalled();
    expect(data).toMatchObject({ seeded: true, head: { releaseState: "abstained" } });
    expect(readOverview).not.toHaveBeenCalled();
  });

  it.each([
    ["the overview is missing", {}, true],
    ["the release cannot be read", { currentRelease: unread }, false],
    ["the totals cannot be read", { totals: unread }, false],
  ])("leaves another tab's status alone when %s", async (_when, answers, seeded) => {
    answerGraphql(answers);

    const data = await loadPnrrDashboardRoute({
      queryClient: new QueryClient(),
      search: {},
      includeOverview: false,
      blockForSsr: true,
      readOverview: async () => null,
    });

    expect(setResponseStatus).not.toHaveBeenCalled();
    expect(data.seeded).toBe(seeded);
  });

  it("says nothing of a status on a visit inside the site, whatever is missing", async () => {
    answerGraphql({ currentRelease: unread });

    const data = await loadPnrrDashboardRoute({
      queryClient: new QueryClient({ defaultOptions: { queries: { retry: false } } }),
      search: {},
      includeOverview: true,
      blockForSsr: false,
      readOverview: async () => null,
    });

    expect(setResponseStatus).not.toHaveBeenCalled();
    expect(data).toEqual({ seeded: true, head: null });
  });

  it("reads no overview for another tab or on a client navigation", async () => {
    const readOverview = vi.fn(async () => serverOverview(FIXTURE_RELEASE_ID));

    await loadPnrrDashboardRoute({
      queryClient: new QueryClient(),
      search: {},
      includeOverview: false,
      blockForSsr: true,
      readOverview,
    });
    await loadPnrrDashboardRoute({
      queryClient: new QueryClient(),
      search: {},
      includeOverview: true,
      blockForSsr: false,
      readOverview,
    });

    expect(readOverview).not.toHaveBeenCalled();
  });
});
