import { afterEach, expect, it, vi } from "vitest";
vi.mock("@/config/env", () => ({
  getApiBaseUrl: () => "https://api.example.com",
}));
vi.mock("@/lib/logger", () => ({
  createLogger: () => ({ info: vi.fn(), error: vi.fn() }),
}));
import { configureBrowserApi } from "./request-credentials";
import { AnalyticsFilterSchema } from "@/schemas/charts";
import {
  fetchEntityAnalytics,
  fetchCompleteAggregatedLineItems,
  entityRankingFilter,
} from "./entity-analytics";

afterEach(() => {
  configureBrowserApi();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});
const filter = AnalyticsFilterSchema.parse({
  account_category: "ch",
  report_period: { type: "YEAR", selection: { dates: ["2024"] } },
  is_territorial_executive: false,
});
const pageInfo = { totalCount: 1, hasNextPage: false, hasPreviousPage: false };

it("uses public native transport with cancellation and preserves unavailable auxiliary amounts", async () => {
  const page = {
    nodes: [
      {
        entity_cui: "777",
        entity_name: "777",
        total_amount: 12,
        amount: 12,
        population: null,
        per_capita_amount: null,
      },
    ],
    pageInfo,
  };
  const fetchMock = vi
    .fn()
    .mockResolvedValue(
      new Response(JSON.stringify({ data: { entityAnalytics: page } })),
    );
  vi.stubGlobal("fetch", fetchMock);
  const signal = new AbortController().signal;
  expect(await fetchEntityAnalytics({ filter, signal })).toEqual(page);
  expect(fetchMock).toHaveBeenCalledWith(
    "https://api.example.com/api/v1/graphql",
    expect.objectContaining({ signal }),
  );
  const request = JSON.parse(String(fetchMock.mock.calls[0]?.[1].body));
  expect(request.variables.filter.is_territorial_executive).toBe(false);
});

it("authenticates the initial 500-row CSV batch while keeping large public first pages immediate", async () => {
  const waitForClerk = vi.fn(async () => true);
  const getBearer = vi.fn(async () => "signed-in");
  configureBrowserApi({ waitForClerk, getBearer });
  const fetchMock = vi.fn<typeof fetch>(async (_url, init) => {
    const rowCount = new Headers(init?.headers).get("authorization") === "Bearer signed-in" ? 500 : 100;
    const nodes = Array.from({ length: rowCount }, (_, index) => ({ entity_cui: String(index) }));
    return Response.json({ data: { entityAnalytics: { nodes, pageInfo: { ...pageInfo, totalCount: 500, hasNextPage: rowCount < 500 } } } });
  });
  vi.stubGlobal("fetch", fetchMock);
  const params = { filter, limit: 500, offset: 0 };
  expect((await fetchEntityAnalytics(params)).nodes).toHaveLength(100);
  expect(waitForClerk).not.toHaveBeenCalled();
  expect(getBearer).not.toHaveBeenCalled();
  expect((await fetchEntityAnalytics({ ...params, forExport: true })).nodes).toHaveLength(500);
  expect(fetchMock).toHaveBeenCalledTimes(2);
});

it.each(["[CNP********]", null, "12.5"])(
  "rejects an unavailable or nonnumeric amount instead of returning a partial total",
  async (amount) => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(
      Response.json({ data: { aggregatedLineItems: { nodes: [{ amount: 0 }, { amount }], pageInfo: { ...pageInfo, totalCount: 2 } } } }),
    ));
    await expect(fetchCompleteAggregatedLineItems(filter)).rejects.toThrow("unavailable amount");
  },
);

it("preserves zero and negative classification amounts", async () => {
  const page = { nodes: [{ amount: 0 }, { amount: -1.25 }], pageInfo: { ...pageInfo, totalCount: 2 } };
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({ data: { aggregatedLineItems: page } })));
  await expect(fetchCompleteAggregatedLineItems(filter)).resolves.toEqual(page);
});

it("does not return a partial classification vector to a treemap", async () => {
  vi.stubGlobal(
    "fetch",
    vi
      .fn()
      .mockResolvedValue(
        new Response(
          JSON.stringify({
            data: { aggregatedLineItems: { nodes: [], pageInfo } },
          }),
        ),
      ),
  );
  await expect(fetchCompleteAggregatedLineItems(filter)).rejects.toThrow(
    "incomplete",
  );
});

it("defaults per-capita rankings to executives while preserving an explicit selection", () => {
  const { is_territorial_executive: _, ...unspecified } = filter;
  expect(
    entityRankingFilter({ ...unspecified, normalization: "per_capita" })
      .is_territorial_executive,
  ).toBe(true);
  expect(
    entityRankingFilter({ ...filter, normalization: "per_capita" })
      .is_territorial_executive,
  ).toBe(false);
  expect(
    entityRankingFilter(unspecified).is_territorial_executive,
  ).toBeUndefined();
});
