import { QueryClient } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { graphqlQuery } from "@/lib/graphql/graphql-client";
import { pnrrLiveQueryKeys } from "../hooks/use-pnrr-live-data";
import { loadPnrrLiveRelease } from "./pnrr-live-route-loader";

vi.mock("@/lib/graphql/graphql-client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/graphql/graphql-client")>()),
  graphqlQuery: vi.fn(),
}));

// The live read path must never reach the legacy overview.
vi.mock("@/server/handlers/pnrr-overview", () => {
  throw new Error("The live PNRR route must not load the legacy overview");
});

const RELEASE_ID = "pnrr-release-v1:mipe-20261015T000000Z";

const release = (
  releaseId = RELEASE_ID,
  state: "served" | "degraded" | "abstained" = "degraded",
) => ({
  releaseId,
  releaseKind: "mipe_scoped",
  state,
  sourceSnapshotAt: "2026-10-15T00:00:00Z",
  completedAt: "2026-11-14T11:00:00Z",
  limitation: "ORDS payment facts are withheld in this release.",
  lanes: [
    {
      lane: "mipe_projects",
      state: "served",
      asOf: "2026-10-15T00:00:00Z",
      suspended: false,
      reasonCodes: [],
    },
    {
      lane: "mipe_indicators",
      state: "served",
      asOf: "2026-10-15T00:00:00Z",
      suspended: false,
      reasonCodes: [],
    },
    {
      lane: "ords_payments_capture",
      state: "abstained",
      asOf: "2026-11-13T06:17:28Z",
      suspended: false,
      reasonCodes: ["payment_policy_pending"],
    },
  ],
});

type Answers = {
  readonly status?: () => unknown;
};

function answerGraphql({
  status = () => ({ pnrrCurrentRelease: release() }),
}: Answers = {}) {
  vi.mocked(graphqlQuery).mockImplementation((async (
    _query: string,
    variables?: Record<string, unknown>,
    options?: { readonly operationName?: string },
  ) => {
      switch (options?.operationName) {
        case "PnrrRelease":
          return status();
        case "PnrrCapabilities":
          return {
            pnrrCapabilities: [
              {
                id: "payments",
                releaseId: (variables as { assertReleaseId: string })
                  .assertReleaseId,
                state: "abstained",
                reasonCodes: ["payment_policy_pending"],
                limitation: "Withheld",
              },
            ],
          };
        default:
          throw new Error(`Unexpected PNRR read ${options?.operationName}`);
      }
  }) as typeof graphqlQuery);
}

const operations = () =>
  vi.mocked(graphqlQuery).mock.calls.map(([, , options]) => options?.operationName);

describe("loadPnrrLiveRelease (SSR)", () => {
  const fetchSpy = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal("fetch", fetchSpy);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("seeds the active release for the browser, and reads nothing else", async () => {
    answerGraphql();
    const queryClient = new QueryClient();

    const result = await loadPnrrLiveRelease({ queryClient, blockForSsr: true });

    expect(result).toEqual({
      seeded: true,
      head: {
        releaseId: RELEASE_ID,
        releaseState: "degraded",
        mipeProjectsAsOf: "2026-10-15T00:00:00Z",
        ordsPaymentsCaptureAsOf: "2026-11-13T06:17:28Z",
      },
    });
    expect(queryClient.getQueryData(pnrrLiveQueryKeys.status())).toBeDefined();
    expect(operations()).toEqual(["PnrrRelease", "PnrrCapabilities"]);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("leaves a failed release read to the browser instead of caching an error", async () => {
    answerGraphql({
      status: () => {
        throw new Error("API down");
      },
    });
    const queryClient = new QueryClient();

    const result = await loadPnrrLiveRelease({
      queryClient,
      blockForSsr: true,
    });

    expect(result).toEqual({ seeded: false, head: null });
    expect(
      queryClient.getQueryState(pnrrLiveQueryKeys.status()),
    ).toBeUndefined();
    expect(operations()).toEqual(["PnrrRelease"]);
  });

  it("names an abstained release as it is", async () => {
    answerGraphql({
      status: () => ({
        pnrrCurrentRelease: release(RELEASE_ID, "abstained"),
      }),
    });

    const result = await loadPnrrLiveRelease({
      queryClient: new QueryClient(),
      blockForSsr: true,
    });

    expect(result.seeded).toBe(true);
    expect(result.head?.releaseState).toBe("abstained");
  });

  it("does not block a client navigation on the release read", async () => {
    answerGraphql();
    const queryClient = new QueryClient();

    const result = await loadPnrrLiveRelease({
      queryClient,
      blockForSsr: false,
    });

    expect(result).toEqual({ seeded: true, head: null });
    // The release read still starts, so the page's hooks find it in flight.
    await vi.waitFor(() =>
      expect(queryClient.getQueryData(pnrrLiveQueryKeys.status())).toBeDefined(),
    );
  });
});
