import { beforeEach, describe, expect, it, vi } from "vitest";
import { graphqlQuery } from "@/lib/graphql/graphql-client";
import {
  fetchRedesignEntityDetails,
  CPI_BASE_YEAR_DEADLINE_MS,
  fetchRedesignEntityExecutionLineItems,
  parseCpiBaseYear,
} from "./entities-redesign";
import type { ReportPeriodInput } from "@/schemas/reporting";

vi.mock("@/lib/graphql/graphql-client", () => ({ graphqlQuery: vi.fn() }));

const metadata = {
  entity: {
    cui: "111",
    organization: { name: "City" },
    territory: null,
    reference: null,
    budget: { presence: true, reportType: "EXECUTION_DETAILED" },
  },
};
const yearPeriod = {
  type: "YEAR",
  selection: { interval: { start: "2023", end: "2025" } },
} as const;
const params = {
  cui: "111",
  normalization: "per_capita" as const,
  reportPeriod: yearPeriod,
};
const series = (points: { periodLabel: string; amount: string }[]) => ({
  totalIncome: points,
  totalExpense: points,
  budgetBalance: points,
});

const cpiAnswer = (unit: string) => ({ executionAnalytics: [{ yAxis: { unit } }] });

beforeEach(() => vi.clearAllMocks());

describe("native entity evolution", () => {
  it.each(["RON", "EUR", "USD"] as const)("routes inflation-adjusted total %s through normalized series", async (currency) => {
    vi.mocked(graphqlQuery).mockResolvedValueOnce(metadata)
      .mockResolvedValueOnce(series([{ periodLabel: "2025", amount: "120" }]))
      .mockResolvedValueOnce(cpiAnswer("RON (real 2025)"));
    const result = await fetchRedesignEntityDetails({ ...params, normalization: "total", currency, inflation_adjusted: true });
    expect(result?.totalExpenses).toBe(120);
    expect(result?.cpiBaseYear).toBe(2025);
    expect(result?.expenseTrend?.yAxis.unit).toBe(`${currency} (real 2025)`);
    expect(vi.mocked(graphqlQuery).mock.calls[1]?.[1]).toMatchObject({ normalized: true, currency, inflationAdjusted: true });
    const document = vi.mocked(graphqlQuery).mock.calls[1]?.[0] ?? "";
    expect(document.match(/inflationAdjusted: \$inflationAdjusted/g)).toHaveLength(3);
  });

  it("uses API creditor-scoped values directly, including zero and negative values", async () => {
    vi.mocked(graphqlQuery)
      .mockResolvedValueOnce(metadata)
      .mockResolvedValueOnce({
        totalIncome: [{ periodLabel: "2025", amount: "0" }],
        totalExpense: [{ periodLabel: "2025", amount: "-12.5" }],
        budgetBalance: [{ periodLabel: "2025", amount: "12.5" }],
      });
    const result = await fetchRedesignEntityDetails({
      ...params,
      mainCreditorCui: "444",
    });
    expect(result).toMatchObject({
      totalIncome: 0,
      totalExpenses: -12.5,
      budgetBalance: 12.5,
    });
    expect(result?.expenseTrend?.data).toEqual([{ x: "2025", y: -12.5 }]);
    expect(vi.mocked(graphqlQuery).mock.calls[1]?.[1]).toMatchObject({
      mainCreditorCui: "444",
      normalized: true,
      summaryYearFrom: 2023,
      summaryYearTo: 2025,
    });
    const query = vi.mocked(graphqlQuery).mock.calls[1]?.[0] ?? "";
    expect(query.match(/budgetTimeseries\(/g)).toHaveLength(3);
    expect(query.match(/mainCreditorCui: \$mainCreditorCui/g)).toHaveLength(3);
    expect(query).toContain("@skip(if: $normalized)");
  });

  it("leaves the current card unavailable when only an older selected year is present", async () => {
    vi.mocked(graphqlQuery)
      .mockResolvedValueOnce(metadata)
      .mockResolvedValueOnce(series([{ periodLabel: "2024", amount: "10" }]));
    const result = await fetchRedesignEntityDetails(params);
    expect(result?.totalIncome).toBeNull();
    expect(result?.incomeTrend?.data).toEqual([{ x: "2024", y: 10 }]);
  });

  it.each([
    [
      { type: "YEAR", selection: { interval: { start: "2023", end: "2025" } } },
      ["2023", "2025"],
    ],
    [
      { type: "YEAR", selection: { dates: ["2025", "2023", "2024"] } },
      ["2023", "2025"],
    ],
    [
      {
        type: "MONTH",
        selection: { interval: { start: "2024-11", end: "2025-01" } },
      },
      ["2024-11", "2025-01"],
    ],
    [
      {
        type: "QUARTER",
        selection: { interval: { start: "2024-Q3", end: "2025-Q1" } },
      },
      ["2024-Q3", "2025-Q1"],
    ],
  ] as const)(
    "does not calculate growth across a missing selected period %j",
    async (period, labels) => {
      vi.mocked(graphqlQuery)
        .mockResolvedValueOnce(metadata)
        .mockResolvedValueOnce(
          series(
            labels.map((periodLabel, i) => ({
              periodLabel,
              amount: String((i + 1) * 10),
            })),
          ),
        );
      const result = await fetchRedesignEntityDetails({
        ...params,
        reportPeriod: period as ReportPeriodInput,
        show_period_growth: true,
      });
      expect(result?.incomeTrend?.data).toEqual([]);
    },
  );

  it.each([
    [
      { type: "YEAR", selection: { dates: ["2025", "2023"] } },
      ["2023", "2025"],
    ],
    [
      {
        type: "MONTH",
        selection: { interval: { start: "2024-12", end: "2025-01" } },
      },
      ["2024-12", "2025-01"],
    ],
    [
      {
        type: "QUARTER",
        selection: { interval: { start: "2024-Q4", end: "2025-Q1" } },
      },
      ["2024-Q4", "2025-Q1"],
    ],
  ] as const)(
    "calculates growth between adjacent selected periods %j",
    async (period, labels) => {
      vi.mocked(graphqlQuery)
        .mockResolvedValueOnce(metadata)
        .mockResolvedValueOnce(
          series(
            labels.map((periodLabel, i) => ({
              periodLabel,
              amount: String((i + 1) * 10),
            })),
          ),
        );
      const result = await fetchRedesignEntityDetails({
        ...params,
        reportPeriod: period as ReportPeriodInput,
        show_period_growth: true,
      });
      expect(result?.incomeTrend?.data).toEqual([{ x: labels[1], y: 100 }]);
    },
  );

  it("reuses one normalized series query for overlapping current and trend ranges", async () => {
    vi.mocked(graphqlQuery)
      .mockResolvedValueOnce(metadata)
      .mockResolvedValueOnce(
        series([
          { periodLabel: "2023", amount: "10" },
          { periodLabel: "2025", amount: "30" },
        ]),
      );
    const result = await fetchRedesignEntityDetails({
      ...params,
      reportPeriod: { type: "YEAR", selection: { dates: ["2025"] } },
      trendPeriod: yearPeriod,
    });
    expect(result?.totalIncome).toBe(30);
    expect(result?.incomeTrend?.data).toEqual([
      { x: "2023", y: 10 },
      { x: "2025", y: 30 },
    ]);
    // Metadata and one series read: nominal values read no CPI base year.
    expect(graphqlQuery).toHaveBeenCalledTimes(2);
  });

  it("keeps nominal creditor summaries independent of normalized API fields", async () => {
    vi.mocked(graphqlQuery)
      .mockResolvedValueOnce(metadata)
      .mockResolvedValueOnce({
        summary: [
          {
            mainCreditorCui: "111",
            year: 2025,
            month: null,
            quarter: null,
            totalIncome: "10",
            totalExpense: "8",
            budgetBalance: "2",
          },
          {
            mainCreditorCui: "444",
            year: 2025,
            month: null,
            quarter: null,
            totalIncome: "20",
            totalExpense: "18",
            budgetBalance: "2",
          },
        ],
      });
    const result = await fetchRedesignEntityDetails({
      ...params,
      normalization: "total",
      mainCreditorCui: "444",
    });
    expect(result).toMatchObject({
      totalIncome: 20,
      totalExpenses: 18,
      budgetBalance: 2,
    });
    expect(vi.mocked(graphqlQuery).mock.calls[1]?.[1]).toMatchObject({
      normalized: false,
    });
  });

  it("does not let a newer disjoint trend value replace the current selection", async () => {
    vi.mocked(graphqlQuery)
      .mockResolvedValueOnce(metadata)
      .mockResolvedValueOnce(
        series([
          { periodLabel: "2023", amount: "10" },
          { periodLabel: "2025", amount: "30" },
        ]),
      );
    const result = await fetchRedesignEntityDetails({
      ...params,
      reportPeriod: { type: "YEAR", selection: { dates: ["2023"] } },
      trendPeriod: { type: "YEAR", selection: { dates: ["2025"] } },
    });
    expect(result?.totalIncome).toBe(10);
    expect(result?.incomeTrend?.data).toEqual([{ x: "2025", y: 30 }]);
  });

  it("skips zero growth denominators and preserves negative-base growth", async () => {
    vi.mocked(graphqlQuery)
      .mockResolvedValueOnce(metadata)
      .mockResolvedValueOnce(
        series([
          { periodLabel: "2023", amount: "0" },
          { periodLabel: "2024", amount: "-10" },
          { periodLabel: "2025", amount: "-5" },
        ]),
      );
    const result = await fetchRedesignEntityDetails({
      ...params,
      show_period_growth: true,
    });
    expect(result?.incomeTrend?.data).toEqual([{ x: "2025", y: 50 }]);
  });

  it("cancels both line-item requests before reading the next cursor", async () => {
    const controller = new AbortController();
    const cancellation = new Error("Period changed");
    const read = vi.mocked(graphqlQuery);
    read.mockImplementation(async (_query, _variables, options) => {
      expect(options?.signal).toBe(controller.signal);
      if (read.mock.calls.length === 2) controller.abort(cancellation);
      return {
        budgetExecutionLineItems: {
          edges: [],
          pageInfo: { hasNextPage: true, endCursor: "unused-next-page" },
        },
      };
    });

    await expect(fetchRedesignEntityExecutionLineItems(params, { signal: controller.signal }))
      .rejects.toBe(cancellation);
    expect(read).toHaveBeenCalledTimes(2);
  });

  describe("line items with no real amounts for their year", () => {
    const lineItemsAnswer = (normalizedAmounts: unknown) => ({
      budgetExecutionLineItems: {
        edges: [{
          node: {
            executionLineItemId: "1", accountCategory: "EXPENSE", fundingSource: "A", fundingSourceId: 1, expenseType: null, anomaly: null,
            functionalCode: "10", functionalName: "Expense", economicCode: "10.01", economicName: "Item",
            ytdAmount: "100", quarterlyAmount: "25", monthlyAmount: "10", normalizedAmounts,
          },
        }],
        pageInfo: { hasNextPage: false, endCursor: null },
      },
    });

    it("stay empty, with no CPI or nominal read of their own (the page asks for nominal ones, from the details)", async () => {
      vi.mocked(graphqlQuery).mockImplementation(async () => lineItemsAnswer(null));
      await expect(
        fetchRedesignEntityExecutionLineItems({ ...params, normalization: "total", inflation_adjusted: true, reportPeriod: { type: "YEAR", selection: { dates: ["2026"] } } }),
      ).resolves.toEqual({ nodes: [], fundingSources: [] });
      expect(graphqlQuery).toHaveBeenCalledTimes(2);
    });

    it("leaves a year with real amounts as it was", async () => {
      vi.mocked(graphqlQuery).mockImplementation(async () => lineItemsAnswer({ ytdAmount: "90", quarterlyAmount: "20", monthlyAmount: "5" }));
      const result = await fetchRedesignEntityExecutionLineItems({ ...params, normalization: "total", inflation_adjusted: true, reportPeriod: { type: "YEAR", selection: { dates: ["2025"] } } });
      expect(result.nodes.map((node) => node.ytd_amount)).toEqual([90, 90]);
      expect(graphqlQuery).toHaveBeenCalledTimes(2);
    });
  });
});


it("keeps missing months as gaps and zero/negative observations as values", async () => {
  vi.mocked(graphqlQuery).mockResolvedValueOnce(metadata).mockResolvedValueOnce(series([
    {periodLabel:"2026-03",amount:"100"},
    {periodLabel:"2026-05",amount:"0"},
    {periodLabel:"2026-06",amount:"-100"},
  ]));
  const result=await fetchRedesignEntityDetails({...params,
    reportPeriod:{type:"MONTH",selection:{interval:{start:"2026-01",end:"2026-06"}}}});
  expect(result?.expenseTrend?.data).toEqual([
    {x:"2026-03",y:100},{x:"2026-05",y:0},{x:"2026-06",y:-100}]);
  expect(result?.expenseTrend?.missingPeriods).toEqual(["2026-01","2026-02","2026-04"]);
});

describe("the CPI base year of real values", () => {
  it.each([
    ["RON (real 2025)", 2025],
    ["EUR/capita (real 2024) (FX 2024)", 2024],
    ["RON (real)", null],
    ["RON", null],
    [undefined, null],
  ] as const)("reads %s as %s", (unit, year) => {
    expect(parseCpiBaseYear(unit)).toBe(year);
  });

  it("reads it with real values only, from the API's own unit, for the page's entity and year", async () => {
    vi.mocked(graphqlQuery).mockResolvedValueOnce(metadata)
      .mockResolvedValueOnce(series([{ periodLabel: "2025", amount: "120" }]))
      .mockResolvedValueOnce(cpiAnswer("RON (real 2025)"));
    const result = await fetchRedesignEntityDetails({ ...params, inflation_adjusted: true });
    expect(result?.cpiBaseYear).toBe(2025);
    expect(result?.expenseTrend?.yAxis.unit).toBe("RON/capita (real 2025)");
    const [document, variables] = vi.mocked(graphqlQuery).mock.calls[2] ?? [];
    expect(document).toContain("query GetBudgetCpiBaseYear");
    expect(variables).toMatchObject({
      inputs: [{ filter: { entity_cuis: ["111"], inflation_adjusted: true, report_period: { selection: { interval: { start: "2025", end: "2025" } } } } }],
    });
  });

  it("reads none for nominal values (the page reads it in the browser)", async () => {
    vi.mocked(graphqlQuery).mockResolvedValueOnce(metadata)
      .mockResolvedValueOnce(series([{ periodLabel: "2025", amount: "120" }]));
    const result = await fetchRedesignEntityDetails(params);
    expect(result?.cpiBaseYear).toBeNull();
    expect(result?.expenseTrend?.yAxis.unit).toBe("RON/capita");
    expect(graphqlQuery).toHaveBeenCalledTimes(2);
  });

  it("never holds the figures past a short deadline: a slow read names no year", async () => {
    vi.useFakeTimers();
    try {
      vi.mocked(graphqlQuery).mockResolvedValueOnce(metadata)
        .mockResolvedValueOnce(series([{ periodLabel: "2025", amount: "120" }]))
        .mockReturnValueOnce(new Promise(() => {}));
      const read = fetchRedesignEntityDetails({ ...params, inflation_adjusted: true });
      await vi.advanceTimersByTimeAsync(CPI_BASE_YEAR_DEADLINE_MS);
      const result = await read;
      expect(result?.totalExpenses).toBe(120);
      expect(result?.cpiBaseYear).toBeNull();
      expect(result?.expenseTrend?.yAxis.unit).toBe("RON/capita (real)");
    } finally {
      vi.useRealTimers();
    }
  });

  it("keeps the page when the read fails: real values then name no year", async () => {
    vi.mocked(graphqlQuery).mockResolvedValueOnce(metadata)
      .mockResolvedValueOnce(series([{ periodLabel: "2025", amount: "120" }]))
      .mockRejectedValueOnce(new Error("analytics down"));
    const result = await fetchRedesignEntityDetails({ ...params, inflation_adjusted: true });
    expect(result?.totalExpenses).toBe(120);
    expect(result?.cpiBaseYear).toBeNull();
    expect(result?.expenseTrend?.yAxis.unit).toBe("RON/capita (real)");
  });
});

describe("the selected year with no price index yet, real values on", () => {
  const year2026 = { type: "YEAR", selection: { interval: { start: "2026", end: "2026" } } } as const;
  const trend = { type: "YEAR", selection: { interval: { start: "2024", end: "2026" } } } as const;
  const real = series([{ periodLabel: "2024", amount: "110" }, { periodLabel: "2025", amount: "120" }]);
  const nominalSummary = {
    summary: [2024, 2025, 2026].map((year) => ({
      mainCreditorCui: "111", year, month: null, quarter: null,
      totalIncome: String(year - 1900), totalExpense: String(year - 1950), budgetBalance: "50",
    })),
  };

  it("shows the year's nominal amounts, says which year, and leaves it out of the real trend (no tick, no row)", async () => {
    vi.mocked(graphqlQuery).mockResolvedValueOnce(metadata)
      .mockResolvedValueOnce(real)
      .mockResolvedValueOnce(cpiAnswer("RON (real 2025)"))
      .mockResolvedValueOnce(nominalSummary);
    const result = await fetchRedesignEntityDetails({ cui: "111", normalization: "total", currency: "RON", inflation_adjusted: true, reportPeriod: year2026, trendPeriod: trend });
    expect(result).toMatchObject({ totalIncome: 126, totalExpenses: 76, budgetBalance: 50, notInflationAdjustedYear: 2026, cpiBaseYear: 2025 });
    expect(result?.expenseTrend?.data).toEqual([{ x: "2024", y: 110 }, { x: "2025", y: 120 }]);
    expect(result?.expenseTrend?.missingPeriods).toEqual([]);
    expect(result?.yearsWithoutPriceIndex).toEqual([2026]);
    expect(result?.expenseTrend?.yAxis.unit).toBe("RON (real 2025)");
    expect(vi.mocked(graphqlQuery).mock.calls[3]?.[1]).toMatchObject({ inflationAdjusted: false, normalized: false });
  });

  it("leaves a year with real amounts unchanged, with no nominal read", async () => {
    vi.mocked(graphqlQuery).mockResolvedValueOnce(metadata)
      .mockResolvedValueOnce(real)
      .mockResolvedValueOnce(cpiAnswer("RON (real 2025)"));
    const result = await fetchRedesignEntityDetails({ cui: "111", normalization: "total", currency: "RON", inflation_adjusted: true, reportPeriod: { type: "YEAR", selection: { interval: { start: "2025", end: "2025" } } }, trendPeriod: trend });
    expect(result).toMatchObject({ totalExpenses: 120, notInflationAdjustedYear: null });
    expect(graphqlQuery).toHaveBeenCalledTimes(3);
  });

  it("decides from the CPI base year, never from missing amounts: an indexed year without real amounts stays as it is", async () => {
    vi.mocked(graphqlQuery).mockResolvedValueOnce(metadata)
      .mockResolvedValueOnce(series([{ periodLabel: "2025", amount: "120" }]))
      .mockResolvedValueOnce(cpiAnswer("RON (real 2025)"));
    const result = await fetchRedesignEntityDetails({ cui: "111", normalization: "total", currency: "RON", inflation_adjusted: true, reportPeriod: { type: "YEAR", selection: { interval: { start: "2024", end: "2024" } } }, trendPeriod: trend });
    expect(result).toMatchObject({ totalExpenses: null, notInflationAdjustedYear: null, yearsWithoutPriceIndex: [2026] });
    expect(graphqlQuery).toHaveBeenCalledTimes(3);
  });

  it("keeps today's N/A when the CPI base year is unknown (its read failed)", async () => {
    vi.mocked(graphqlQuery).mockResolvedValueOnce(metadata)
      .mockResolvedValueOnce(real)
      .mockRejectedValueOnce(new Error("analytics down"));
    const result = await fetchRedesignEntityDetails({ cui: "111", normalization: "total", currency: "RON", inflation_adjusted: true, reportPeriod: year2026, trendPeriod: trend });
    expect(result).toMatchObject({ totalExpenses: null, notInflationAdjustedYear: null, yearsWithoutPriceIndex: [] });
    expect(result?.expenseTrend?.missingPeriods).toEqual(["2026"]);
    expect(graphqlQuery).toHaveBeenCalledTimes(3);
  });
});

describe("the entity's own report type", () => {
  it("stays the entity's own when the page asks for another report", async () => {
    vi.mocked(graphqlQuery)
      .mockResolvedValueOnce({ entity: { ...metadata.entity, budget: { presence: true, reportType: "EXECUTION_AGG_PRINCIPAL" } } })
      .mockResolvedValueOnce(series([{ periodLabel: "2025", amount: "10" }]));
    const result = await fetchRedesignEntityDetails({ ...params, reportType: "DETAILED" });
    expect(result?.default_report_type).toBe("DETAILED");
    expect(result?.entity_report_type).toBe("PRINCIPAL_AGGREGATED");
  });
});

