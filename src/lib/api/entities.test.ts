import { describe, it, expect, vi, beforeEach } from "vitest";

// Mock the logger module before importing entities
vi.mock("@/lib/logger", () => ({
  createLogger: vi.fn(() => ({
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
    debug: vi.fn(),
  })),
}));

// Mock the graphql module
vi.mock("./graphql", () => ({
  graphqlRequest: vi.fn(),
}));

vi.mock("@/lib/graphql/graphql-client", () => ({
  graphqlQuery: vi.fn(),
}));

import {
  filterLineItems,
  getEntityDetails,
  getEntityProfile,
  getEntityRelationships,
  getEntityReports,
  getEntityRoutingSummary,
  getReportsConnection,
  getEntityExecutionLineItems,
  searchEntities,
  type ExecutionLineItem,
} from "./entities";
import { fetchLatestExecutionMonth } from "./entities-redesign";
import { graphqlQuery } from "@/lib/graphql/graphql-client";

// Helper to create mock line items
function createLineItem(
  overrides: Partial<ExecutionLineItem> = {},
): ExecutionLineItem {
  return {
    line_item_id: "test-id",
    account_category: "ch",
    funding_source_id: 1,
    ytd_amount: 1000,
    quarterly_amount: 250,
    monthly_amount: 100,
    amount: 1000,
    ...overrides,
  };
}

describe("entities api", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("getEntityDetails", () => {
    const mockParams = {
      cui: "123456",
      reportPeriod: {
        type: "YEAR",
        selection: { interval: { start: "2024", end: "2024" } },
      } as const,
      normalization: "total" as const,
      currency: "RON" as const,
    };

    it("should fetch and return entity details successfully", async () => {
      const metadataResponse = {
        entity: {
          cui: "123456",
          organization: { name: "Test Entity" },
          territory: {
            name: "Test City",
            countyCode: "TS",
            countyName: "Test County",
            sirutaCode: "123",
            population: 1000,
            id: 10,
            level: "uat",
            kind: "municipality",
            territoryKey: "siruta:123",
            parentId: 1,
            nutsCode: null,
          },
          reference: {
            name: "Test Entity",
            address: "Test address",
            entityType: "uat",
            isUat: true,
            isTerritorialExecutive: true,
            defaultReportType:
              "Executie bugetara agregata la nivel de ordonator principal",
            territory: null,
          },
          budget: { presence: true, reportType: "EXECUTION_AGG_PRINCIPAL" },
        },
      };
      const budgetResponse = {
        summary: [
          {
            mainCreditorCui: "123456",
            year: 2024,
            month: null,
            quarter: null,
            totalIncome: "1000.50",
            totalExpense: "800.25",
            budgetBalance: "200.25",
          },
        ],
        currentIncome: [{ periodLabel: "2024", amount: "1000.50" }],
        currentExpense: [{ periodLabel: "2024", amount: "800.25" }],
        currentBalance: [{ periodLabel: "2024", amount: "200.25" }],
        trendIncome: [{ periodLabel: "2024", amount: "1000.50" }],
        trendExpense: [{ periodLabel: "2024", amount: "800.25" }],
        trendBalance: [{ periodLabel: "2024", amount: "200.25" }],
      };

      vi.mocked(graphqlQuery)
        .mockResolvedValueOnce(metadataResponse)
        .mockResolvedValueOnce(budgetResponse);

      // The SSR deadline relies on the query's abort signal reaching both legs.
      const signal = new AbortController().signal;
      const result = await getEntityDetails(mockParams, { signal });

      expect(graphqlQuery).toHaveBeenNthCalledWith(
        1,
        expect.stringContaining("query GetEntityMetadata"),
        { cui: "123456", populationYear: 2024 },
        { operationName: "entity-metadata", auth: "none", signal },
      );
      expect(graphqlQuery).toHaveBeenNthCalledWith(
        2,
        expect.stringContaining("query GetEntityBudget"),
        expect.objectContaining({
          cui: "123456",
          reportType: "EXECUTION_AGG_PRINCIPAL",
          normalization: "TOTAL",
        }),
        { operationName: "entity-budget", auth: "none", signal },
      );
      expect(result).toMatchObject({
        cui: "123456",
        name: "Test Entity",
        address: "Test address",
        default_report_type: "PRINCIPAL_AGGREGATED",
        totalIncome: 1000.5,
        totalExpenses: 800.25,
        budgetBalance: 200.25,
      });
      expect(result?.is_territorial_executive).toBe(true);
      expect(result?.uat).toMatchObject({
        id: 10,
        level: "uat",
        kind: "municipality",
        territory_key: "siruta:123",
        parent_id: 1,
        nuts_code: null,
      });
      expect(vi.mocked(graphqlQuery).mock.calls[0]?.[0]).toContain(
        "isTerritorialExecutive",
      );
      expect(result?.incomeTrend?.data).toEqual([{ x: "2024", y: 1000.5 }]);
      // An answer without the newest complete year (older recordings, mocks) still parses; the calendar then decides.
      expect(vi.mocked(graphqlQuery).mock.calls[0]?.[0]).toContain("latestCompleteYear");
      expect(result?.latestCompleteYear).toBeNull();
    });

    it.each([
      ["a court's other code", { cui: "47373081", name: "TRIBUNALUL CLUJ", holds: "STAFF_COSTS" }, { cui: "47373081", name: "TRIBUNALUL CLUJ", holds: "STAFF_COSTS" }],
      ["none, as for any other institution", null, undefined],
      ["none, for costs this page has no words for", { cui: "47373081", name: "TRIBUNALUL CLUJ", holds: "SOMETHING_NEW" }, undefined],
    ])("carries %s (ENT-Y1J0)", async (_what, courtCostsCounterpart, expected) => {
      vi.mocked(graphqlQuery).mockResolvedValueOnce({
        entity: {
          cui: "4565300",
          organization: { name: "TRIBUNALUL CLUJ" },
          territory: null,
          reference: null,
          budget: { presence: true, reportType: "EXECUTION_DETAILED" },
          courtCostsCounterpart,
        },
      }).mockResolvedValueOnce({ summary: [] });
      const result = await getEntityDetails({ ...mockParams, cui: "4565300" });
      expect(vi.mocked(graphqlQuery).mock.calls[0]?.[0]).toContain("courtCostsCounterpart { cui name holds }");
      expect(result?.courtCostsCounterpart).toEqual(expected);
    });

    it.each([
      ["no institution above", { cui1: null, cui2: null }, true],
      ["only itself above", { cui1: " 4305857 ", cui2: "" }, true],
      ["one above", { cui1: "4192910", cui2: null }, undefined],
      ["one above beside itself", { cui1: "4305857", cui2: "4192910" }, undefined],
      ["an answer that does not say", undefined, undefined],
    ])("says that an institution stands alone only when the list says so: %s", async (_what, parents, expected) => {
      vi.mocked(graphqlQuery).mockResolvedValueOnce({
        entity: {
          cui: "4305857",
          organization: null,
          territory: null,
          reference: { name: "MUNICIPIUL CLUJ-NAPOCA", address: null, entityType: "uat", isUat: true, isTerritorialExecutive: true, defaultReportType: null, territory: null, parents },
          budget: { presence: true, reportType: "EXECUTION_AGG_PRINCIPAL" },
        },
      }).mockResolvedValueOnce({ summary: [] });
      const result = await getEntityDetails({ ...mockParams, cui: "4305857" });
      expect(vi.mocked(graphqlQuery).mock.calls[0]?.[0]).toContain("parents { cui1 cui2 }");
      expect(result?.stands_alone).toBe(expected);
    });

    it("carries the data's newest complete year, which decides the partial year", async () => {
      vi.mocked(graphqlQuery)
        .mockResolvedValueOnce({
          entity: {
            cui: "123456",
            organization: { name: "Test Entity" },
            territory: null,
            reference: null,
            budget: { presence: true, reportType: "EXECUTION_AGG_PRINCIPAL", latestCompleteYear: 2025 },
          },
        })
        .mockResolvedValueOnce({ summary: [] });

      const result = await getEntityDetails(mockParams);

      expect(result?.latestCompleteYear).toBe(2025);
    });

    it("scopes summary values to a requested main creditor", async () => {
      vi.mocked(graphqlQuery)
        .mockResolvedValueOnce({
          entity: {
            cui: "123456",
            organization: { name: "Test Entity" },
            territory: null,
            reference: {
              name: "Test Entity",
              address: null,
              entityType: "public_entity",
              isUat: false,
              isTerritorialExecutive: false,
              defaultReportType: "Executie bugetara detaliata",
              territory: null,
            },
            budget: { presence: true, reportType: "EXECUTION_DETAILED" },
          },
        })
        .mockResolvedValueOnce({
          summary: [
            {
              mainCreditorCui: "parent-1",
              year: 2024,
              month: null,
              quarter: null,
              totalIncome: "100",
              totalExpense: "80",
              budgetBalance: "20",
            },
            {
              mainCreditorCui: "parent-2",
              year: 2024,
              month: null,
              quarter: null,
              totalIncome: "200",
              totalExpense: "160",
              budgetBalance: "40",
            },
          ],
          currentIncome: [{ periodLabel: "2024", amount: "300" }],
          currentExpense: [{ periodLabel: "2024", amount: "240" }],
          currentBalance: [{ periodLabel: "2024", amount: "60" }],
          trendIncome: [{ periodLabel: "2024", amount: "300" }],
          trendExpense: [{ periodLabel: "2024", amount: "240" }],
          trendBalance: [{ periodLabel: "2024", amount: "60" }],
        });

      const result = await getEntityDetails({
        ...mockParams,
        reportType: "DETAILED",
        mainCreditorCui: "parent-1",
      });

      expect(result).toMatchObject({
        totalIncome: 100,
        totalExpenses: 80,
        budgetBalance: 20,
      });
    });

    it("should handle null response from graphql", async () => {
      vi.mocked(graphqlQuery).mockResolvedValue({ entity: null });

      const result = await getEntityDetails(mockParams);

      expect(result).toBeNull();
    });

    it("treats an echoed CUI with no record, organisation, territory or budget as missing", async () => {
      vi.mocked(graphqlQuery).mockResolvedValue({
        entity: {
          cui: "999999991",
          annualPopulation: null,
          organization: null,
          territory: null,
          reference: null,
          budget: { presence: false, reportType: null },
        },
      });

      await expect(getEntityDetails(mockParams)).resolves.toBeNull();
    });

    it("answers only for institutions: a name alone is none, and is not kept with the answer", async () => {
      vi.mocked(graphqlQuery).mockResolvedValue({
        entity: {
          cui: "1",
          annualPopulation: null,
          organization: { name: "Not An Institution" },
          territory: null,
          reference: null,
          budget: { presence: false, reportType: null },
        },
      });
      const sources: unknown[] = [];

      await expect(
        getEntityDetails(mockParams, {
          readSource: async (_queryKey, load) => {
            const source = await load();
            sources.push(source);
            return source;
          },
        }),
      ).resolves.toBeNull();
      // What the page keeps in its cache travels with its HTML.
      expect(JSON.stringify(sources)).not.toContain("Not An Institution");
    });

    it("marks a code that reports a budget and is not on the public institutions list", async () => {
      const answer = (reference: object | null) => ({
        entity: { cui: "123456", organization: { name: "123456" }, territory: null, reference, budget: { presence: false, reportType: "EXECUTION_DETAILED" } },
      });
      const listed = { name: "Listed", address: null, entityType: null, isUat: false, isTerritorialExecutive: false, defaultReportType: null, territory: null };
      vi.mocked(graphqlQuery).mockResolvedValueOnce(answer(null)).mockResolvedValueOnce(answer(listed));

      await expect(getEntityDetails(mockParams)).resolves.toMatchObject({ cui: "123456", unlisted: true });
      await expect(getEntityDetails(mockParams)).resolves.not.toHaveProperty("unlisted");
    });

    it("should rethrow errors", async () => {
      const error = new Error("API Error");
      vi.mocked(graphqlQuery).mockRejectedValue(error);

      await expect(getEntityDetails(mockParams)).rejects.toThrow("API Error");
    });
  });

  describe("getEntityRelationships", () => {
    it("should return children and parents", async () => {
      const relationshipResponse = {
        referencePublicEntity: { parents: { cui1: "222", cui2: null } },
        referencePublicEntityChildren: [{ cui: "111", name: "Child" }],
      };
      const labelResponse = {
        organizationLabels: [
          { cui: "222", canonicalName: "Parent", status: "named" },
        ],
      };
      vi.mocked(graphqlQuery)
        .mockResolvedValueOnce(relationshipResponse)
        .mockResolvedValueOnce(labelResponse);

      const result = await getEntityRelationships("123456");

      expect(graphqlQuery).toHaveBeenCalledWith(
        expect.stringContaining("query GetEntityRelationships"),
        { cui: "123456" },
        expect.objectContaining({ operationName: "entity-relationships" }),
      );
      expect(result).toEqual({
        children: [{ cui: "111", name: "Child" }],
        parents: [{ cui: "222", name: "Parent" }],
      });
    });

    it("should return empty arrays when response is null", async () => {
      vi.mocked(graphqlQuery).mockResolvedValue({
        referencePublicEntity: null,
        referencePublicEntityChildren: [],
      });

      const result = await getEntityRelationships("123456");

      expect(result).toEqual({ children: [], parents: [] });
    });
  });

  describe("getEntityRoutingSummary", () => {
    it.each([true, false])(
      "preserves executive=%s independently of the UAT flag",
      async (executive) => {
        vi.mocked(graphqlQuery).mockResolvedValue({
          referencePublicEntity: {
            cui: "444",
            entityType: "admin_county_council",
            isUat: !executive,
            isTerritorialExecutive: executive,
          },
        });
        const result = await getEntityRoutingSummary("444");
        expect(result).toMatchObject({
          is_territorial_executive: executive,
          is_uat: !executive,
        });
        expect(vi.mocked(graphqlQuery).mock.calls[0]?.[0]).toContain(
          "isTerritorialExecutive",
        );
      },
    );

    it("should return routing summary", async () => {
      const mockResponse = {
        referencePublicEntity: {
          cui: "123456",
          entityType: "admin_municipality",
          isUat: true,
          isTerritorialExecutive: true,
        },
      };

      vi.mocked(graphqlQuery).mockResolvedValue(mockResponse);

      const result = await getEntityRoutingSummary("123456");

      expect(graphqlQuery).toHaveBeenCalledWith(
        expect.stringContaining("query GetEntityRoutingSummary"),
        { cui: "123456" },
        expect.objectContaining({ operationName: "entity-routing-summary" }),
      );
      expect(result).toEqual({
        cui: "123456",
        entity_type: "admin_municipality",
        is_uat: true,
        is_territorial_executive: true,
      });
    });

    it("should return null when entity is missing", async () => {
      vi.mocked(graphqlQuery).mockResolvedValue({
        referencePublicEntity: null,
      });

      const result = await getEntityRoutingSummary("123456");

      expect(result).toBeNull();
    });
  });

  describe("getEntityProfile", () => {
    it("returns the honest absent state while the redesign profile is unavailable", async () => {
      const result = await getEntityProfile("123456");

      expect(result).toBeNull();
      expect(graphqlQuery).not.toHaveBeenCalled();
    });
  });

  describe("fetchLatestExecutionMonth", () => {
    const params = { cui: "123456", reportType: "PRINCIPAL_AGGREGATED" } as const;

    it.each([undefined, ""])("reads all months without an empty creditor (%s)", async (mainCreditorCui) => {
      vi.mocked(graphqlQuery).mockResolvedValue({
        budgetTimeseries: [
          { periodLabel: "2025-12" },
          { periodLabel: "2026-02" },
          { periodLabel: "2026-13" },
          { periodLabel: "2026-01" },
        ],
      });
      const { signal } = new AbortController();
      expect(await fetchLatestExecutionMonth({ ...params, mainCreditorCui }, signal)).toBe("2026-02");

      expect(graphqlQuery).toHaveBeenCalledTimes(1);
      const [document, variables, options] = vi.mocked(graphqlQuery).mock.calls[0];
      expect(document).toContain("query GetEntityLatestExecutionMonth");
      expect(document).toContain("frequency: MONTH");
      expect(document).toContain("metric: INCOME");
      expect(document).toContain("normalization: TOTAL");
      expect(document).not.toMatch(/yearFrom|yearTo/);
      expect(variables).toStrictEqual({ cui: "123456", reportType: "EXECUTION_AGG_PRINCIPAL" });
      expect(options).toMatchObject({ auth: "none", signal });
    });

    it("scopes the series to a supplied main creditor", async () => {
      vi.mocked(graphqlQuery).mockResolvedValue({ budgetTimeseries: [] });
      await fetchLatestExecutionMonth({ ...params, mainCreditorCui: "654321" });
      expect(vi.mocked(graphqlQuery).mock.calls[0][1]).toMatchObject({ mainCreditorCui: "654321" });
    });

    it.each([
      { budgetTimeseries: [] },
      { budgetTimeseries: [{ periodLabel: "2026-00" }, { periodLabel: "2026-1" }, { periodLabel: null }, {}] },
      { budgetTimeseries: null },
    ])("returns null without a valid monthly label", async (response) => {
      vi.mocked(graphqlQuery).mockResolvedValue(response);
      expect(await fetchLatestExecutionMonth(params)).toBeNull();
    });
  });

  describe("getEntityReports", () => {
    it("should return reports connection", async () => {
      const mockResponse = {
        budgetReports: {
          items: [
            {
              reportId: "1",
              entityCui: "123456",
              entityName: "Test Entity",
              reportType: "Executie bugetara detaliata",
              mainCreditorCui: null,
              reportDate: "2024-12-31",
              reportingYear: 2024,
              budgetSectorId: 1,
              downloadLinks: [],
            },
          ],
          total: 1,
          estimated: false,
          caveats: [],
        },
      };
      vi.mocked(graphqlQuery).mockResolvedValue(mockResponse);

      const result = await getEntityReports("123456");

      expect(graphqlQuery).toHaveBeenCalledWith(
        expect.stringContaining("query GetEntityReports"),
        expect.objectContaining({ filter: { entityCui: { eq: "123456" } } }),
        expect.objectContaining({ operationName: "entity-reports" }),
      );
      expect(result?.nodes[0]).toMatchObject({
        report_id: "1",
        reporting_year: 2024,
      });
    });
  });

  describe("getReportsConnection", () => {
    it("should return reports connection", async () => {
      const mockResponse = {
        budgetReports: {
          items: [],
          total: 0,
          estimated: false,
          caveats: [],
        },
      };
      vi.mocked(graphqlQuery).mockResolvedValue(mockResponse);

      const result = await getReportsConnection({ entity_cui: "123456" });

      expect(graphqlQuery).toHaveBeenCalledWith(
        expect.stringContaining("query GetEntityReports"),
        expect.any(Object),
        expect.objectContaining({ operationName: "entity-reports" }),
      );
      expect(result).toEqual({
        nodes: [],
        pageInfo: { totalCount: 0, hasNextPage: false, hasPreviousPage: false },
      });
    });

    it("maps report dates and commitment report labels to the redesign filter", async () => {
      vi.mocked(graphqlQuery).mockResolvedValue({
        budgetReports: {
          items: [],
          total: 0,
          estimated: false,
          caveats: [],
        },
      });

      await getReportsConnection({
        entity_cui: "123456",
        report_type: "COMMITMENT_PRINCIPAL_AGGREGATED",
        report_date_start: "2024-01-01",
        report_date_end: "2024-12-31",
      });

      expect(graphqlQuery).toHaveBeenCalledWith(
        expect.any(String),
        expect.objectContaining({
          filter: {
            entityCui: { eq: "123456" },
            reportType: {
              eq: "Executie - Angajamente bugetare agregat principal",
            },
            reportDate: {
              between: { from: "2024-01-01", to: "2024-12-31" },
            },
          },
        }),
        expect.any(Object),
      );
    });
  });

  describe("getEntityExecutionLineItems", () => {
    const mockParams = {
      cui: "123456",
      reportPeriod: {
        type: "YEAR",
        selection: { interval: { start: "2024", end: "2024" } },
      } as const,
      normalization: "total" as const,
    };

    it("should fetch and merge execution line items", async () => {
      const expenseResponse = {
        budgetExecutionLineItems: {
          edges: [
            {
              node: {
                executionLineItemId: "1",
                accountCategory: "EXPENSE",
                fundingSource: "A",
                fundingSourceId: 1,
                expenseType: null,
                anomaly: null,
                functionalCode: "10",
                functionalName: "Expense",
                economicCode: "10.01",
                economicName: "Expense item",
                ytdAmount: "100",
                quarterlyAmount: "25",
                monthlyAmount: "10",
              },
            },
          ],
          pageInfo: { hasNextPage: false, endCursor: null },
        },
      };
      const incomeResponse = {
        budgetExecutionLineItems: {
          edges: [
            {
              node: {
                executionLineItemId: "2",
                accountCategory: "INCOME",
                fundingSource: "B",
                fundingSourceId: 2,
                expenseType: null,
                anomaly: null,
                functionalCode: "20",
                functionalName: "Income",
                economicCode: null,
                economicName: null,
                ytdAmount: "200",
                quarterlyAmount: "50",
                monthlyAmount: "20",
              },
            },
          ],
          pageInfo: { hasNextPage: false, endCursor: null },
        },
      };
      vi.mocked(graphqlQuery)
        .mockResolvedValueOnce(expenseResponse)
        .mockResolvedValueOnce(incomeResponse);

      const result = await getEntityExecutionLineItems(mockParams);

      expect(graphqlQuery).toHaveBeenCalledTimes(2);
      expect(result.nodes).toHaveLength(2);
      // Verify amount mapping for YEAR type
      expect(result.nodes[0].amount).toBe(100);
      expect(result.nodes[1].amount).toBe(200);
    });

    it("should map amount correctly for monthly period", async () => {
      const mockResponse = {
        budgetExecutionLineItems: {
          edges: [
            {
              node: {
                executionLineItemId: "1",
                accountCategory: "EXPENSE",
                fundingSource: null,
                fundingSourceId: 1,
                expenseType: null,
                anomaly: null,
                functionalCode: "10",
                functionalName: null,
                economicCode: null,
                economicName: null,
                ytdAmount: "100",
                quarterlyAmount: null,
                monthlyAmount: "10",
              },
            },
          ],
          pageInfo: { hasNextPage: false, endCursor: null },
        },
      };
      const emptyResponse = {
        budgetExecutionLineItems: {
          edges: [],
          pageInfo: { hasNextPage: false, endCursor: null },
        },
      };
      vi.mocked(graphqlQuery)
        .mockResolvedValueOnce(mockResponse)
        .mockResolvedValueOnce(emptyResponse);

      const result = await getEntityExecutionLineItems({
        ...mockParams,
        reportPeriod: {
          type: "MONTH",
          selection: { interval: { start: "2024-01", end: "2024-01" } },
        },
      });

      expect(result.nodes[0].amount).toBe(10);
    });

    it.each([
      ["YEAR", "2024", 100],
      ["QUARTER", "2024-Q1", 25],
    ] as const)(
      "uses the selected %s amount without treating an interval as a month",
      async (type, period, expected) => {
        vi.mocked(graphqlQuery)
          .mockResolvedValueOnce({
            budgetExecutionLineItems: {
              edges: [
                {
                  node: {
                    executionLineItemId: "period-eligibility",
                    accountCategory: "EXPENSE",
                    fundingSource: "A",
                    fundingSourceId: 1,
                    expenseType: null,
                    anomaly: null,
                    functionalCode: "65",
                    functionalName: null,
                    economicCode: "10.01",
                    economicName: null,
                    ytdAmount: "100",
                    quarterlyAmount: "25",
                    monthlyAmount: "999",
                    isMonthly: false,
                    isQuarterly: type === "QUARTER",
                    isYearly: type === "YEAR",
                  },
                },
              ],
              pageInfo: { hasNextPage: false, endCursor: null },
            },
          })
          .mockResolvedValueOnce({
            budgetExecutionLineItems: {
              edges: [],
              pageInfo: { hasNextPage: false, endCursor: null },
            },
          });
        const result = await getEntityExecutionLineItems({
          ...mockParams,
          reportPeriod: {
            type,
            selection: { interval: { start: period, end: period } },
          },
        });
        expect(result.nodes).toHaveLength(1);
        expect(result.nodes[0].amount).toBe(expected);
      },
    );

    it("uses server-normalized line items when both categories cancel to zero", async () => {
      const expenseResponse = {
        budgetExecutionLineItems: {
          edges: [
            {
              node: {
                executionLineItemId: "1",
                accountCategory: "EXPENSE",
                fundingSource: null,
                fundingSourceId: 1,
                expenseType: null,
                anomaly: null,
                functionalCode: "10",
                functionalName: null,
                economicCode: null,
                economicName: null,
                ytdAmount: "100",
                quarterlyAmount: "25",
                monthlyAmount: "10",
                normalizedAmounts: {
                  ytdAmount: "0.1",
                  quarterlyAmount: "0.025",
                  monthlyAmount: "0.01",
                },
              },
            },
          ],
          pageInfo: { hasNextPage: false, endCursor: null },
        },
      };
      const original = expenseResponse.budgetExecutionLineItems.edges[0].node;
      expenseResponse.budgetExecutionLineItems.edges.push(
        {
          node: {
            ...original,
            executionLineItemId: "2",
            ytdAmount: "-100",
            quarterlyAmount: "-25",
            monthlyAmount: "-10",
            normalizedAmounts: {
              ytdAmount: "-0.1",
              quarterlyAmount: "-0.025",
              monthlyAmount: "-0.01",
            },
          },
        },
        {
          node: {
            ...original,
            executionLineItemId: "3",
            ytdAmount: "0",
            quarterlyAmount: "0",
            monthlyAmount: "0",
            normalizedAmounts: {
              ytdAmount: "0",
              quarterlyAmount: "0",
              monthlyAmount: "0",
            },
          },
        },
      );
      const incomeResponse = {
        budgetExecutionLineItems: {
          ...expenseResponse.budgetExecutionLineItems,
          edges: expenseResponse.budgetExecutionLineItems.edges.map(
            ({ node }) => ({
              node: {
                ...node,
                executionLineItemId: "income-" + node.executionLineItemId,
                accountCategory: "INCOME",
              },
            }),
          ),
        },
      };
      vi.mocked(graphqlQuery)
        .mockResolvedValueOnce(expenseResponse)
        .mockResolvedValueOnce(incomeResponse);

      const result = await getEntityExecutionLineItems({
        ...mockParams,
        normalization: "per_capita",
      });

      expect(result.nodes).toHaveLength(6);
      expect(result.nodes.map((row) => row.amount)).toEqual([
        0.1, -0.1, 0, 0.1, -0.1, 0,
      ]);
      expect(graphqlQuery).toHaveBeenCalledTimes(2);
      expect(
        vi
          .mocked(graphqlQuery)
          .mock.calls.every(
            ([query, variables]) =>
              !query.includes("GetEntityLineItemNormalization") &&
              variables?.normalization === "PER_CAPITA",
          ),
      ).toBe(true);
      expect(result.nodes[0]).toMatchObject({
        ytd_amount: 0.1,
        quarterly_amount: 0.025,
        monthly_amount: 0.01,
        amount: 0.1,
      });
    });
  });

  describe("searchEntities", () => {
    it("reads a named municipality through the native public directory", async () => {
      const node = { cui: "4611538", name: "COMUNA CORBEANCA", is_uat: true };
      vi.mocked(graphqlQuery).mockResolvedValue({ referencePublicEntities: { edges: [{ node }] } });
      expect(await searchEntities("Corbeanca", 8, { isUat: true, excludeCounty: true })).toEqual([node]);
      expect(graphqlQuery).toHaveBeenCalledWith(
        expect.stringContaining("referencePublicEntities"),
        { filter: { name: { contains: "Corbeanca" }, isUat: { eq: true }, exclude: { category: { in: ["uat_county", "admin_county_council"] } } }, limit: 8 },
        { auth: "none" },
      );
    });

    it("uses an exact CUI filter and excludes county councils when requested", async () => {
      vi.mocked(graphqlQuery).mockResolvedValue({
        referencePublicEntities: { edges: [] },
      });
      expect(await searchEntities("123", 8, { excludeCounty: true })).toEqual([]);
      expect(graphqlQuery).toHaveBeenCalledWith(expect.any(String), { filter: { cui: { eq: "123" }, exclude: { category: { in: ["uat_county", "admin_county_council"] } } }, limit: 8 }, { auth: "none" });
    });

    it("skips a blank search", async () => {
      await expect(searchEntities(" ")).resolves.toEqual([]);
      expect(graphqlQuery).not.toHaveBeenCalled();
    });

    it("propagates failed or incomplete reads", async () => {
      vi.mocked(graphqlQuery).mockRejectedValueOnce(new Error("API Error")).mockResolvedValueOnce({});
      await expect(searchEntities("test")).rejects.toThrow("API Error");
      await expect(searchEntities("test")).rejects.toThrow("Entity search returned no result list");
    });

    it("accepts an empty native result", async () => {
      vi.mocked(graphqlQuery).mockResolvedValue({ referencePublicEntities: { edges: [] } });
      await expect(searchEntities("test")).resolves.toEqual([]);
    });
  });
});

describe("filterLineItems", () => {
  const sampleItems: readonly ExecutionLineItem[] = [
    createLineItem({
      line_item_id: "1",
      economicClassification: {
        economic_code: "10.01",
        economic_name: "Personnel",
      },
    }),
    createLineItem({
      line_item_id: "2",
      economicClassification: {
        economic_code: "10.02",
        economic_name: "Salaries",
      },
    }),
    createLineItem({
      line_item_id: "3",
      economicClassification: {
        economic_code: "20.01",
        economic_name: "Goods",
      },
    }),
    createLineItem({
      line_item_id: "4",
      economicClassification: {
        economic_code: "20.05",
        economic_name: "Services",
      },
    }),
    createLineItem({
      line_item_id: "5",
      economicClassification: {
        economic_code: "30.01",
        economic_name: "Capital",
      },
    }),
    createLineItem({
      line_item_id: "6",
      economicClassification: null,
      anomaly: "MISSING_LINE_ITEM",
    }),
    createLineItem({
      line_item_id: "7",
      economicClassification: {
        economic_code: "10.03",
        economic_name: "Bonuses",
      },
      anomaly: "YTD_ANOMALY",
    }),
  ];

  describe("no filter", () => {
    it("returns all items when filter is undefined", () => {
      const result = filterLineItems(sampleItems, undefined);
      expect(result).toHaveLength(7);
    });

    it("returns all items when filter is empty string", () => {
      const result = filterLineItems(sampleItems, "");
      expect(result).toHaveLength(7);
    });
  });

  describe("economic:all filter", () => {
    it("returns all items", () => {
      const result = filterLineItems(sampleItems, "economic:all");
      expect(result).toHaveLength(7);
    });
  });

  describe("economic:personal filter", () => {
    it("returns only items with economic code starting with 10", () => {
      const result = filterLineItems(sampleItems, "economic:personal");

      expect(result).toHaveLength(3);
      expect(
        result.every((item) =>
          item.economicClassification?.economic_code.startsWith("10"),
        ),
      ).toBe(true);
    });
  });

  describe("economic:goods filter", () => {
    it("returns only items with economic code starting with 20", () => {
      const result = filterLineItems(sampleItems, "economic:goods");

      expect(result).toHaveLength(2);
      expect(
        result.every((item) =>
          item.economicClassification?.economic_code.startsWith("20"),
        ),
      ).toBe(true);
    });
  });

  describe("economic:others filter", () => {
    it("returns items with economic code not starting with 10 or 20", () => {
      const result = filterLineItems(sampleItems, "economic:others");

      // Should include 30.01 and the null classification item
      expect(result).toHaveLength(2);
      expect(
        result.every((item) => {
          const code = item.economicClassification?.economic_code || "";
          return !code.startsWith("10") && !code.startsWith("20");
        }),
      ).toBe(true);
    });
  });

  describe("anomaly:missing filter", () => {
    it("returns only items with MISSING_LINE_ITEM anomaly", () => {
      const result = filterLineItems(sampleItems, "anomaly:missing");

      expect(result).toHaveLength(1);
      expect(result[0]!.anomaly).toBe("MISSING_LINE_ITEM");
    });
  });

  describe("anomaly:value_changed filter", () => {
    it("returns only items with YTD_ANOMALY", () => {
      const result = filterLineItems(sampleItems, "anomaly:value_changed");

      expect(result).toHaveLength(1);
      expect(result[0]!.anomaly).toBe("YTD_ANOMALY");
    });
  });

  describe("unknown filter", () => {
    it("returns all items for unknown filter values", () => {
      const result = filterLineItems(sampleItems, "unknown:filter");
      expect(result).toHaveLength(7);
    });
  });

  describe("edge cases", () => {
    it("handles empty items array", () => {
      const result = filterLineItems([], "economic:personal");
      expect(result).toHaveLength(0);
    });

    it("handles items with null economic classification", () => {
      const itemsWithNull: readonly ExecutionLineItem[] = [
        createLineItem({ line_item_id: "1", economicClassification: null }),
        createLineItem({
          line_item_id: "2",
          economicClassification: {
            economic_code: "10.01",
            economic_name: "Test",
          },
        }),
      ];

      const personalResult = filterLineItems(
        itemsWithNull,
        "economic:personal",
      );
      expect(personalResult).toHaveLength(1);

      const othersResult = filterLineItems(itemsWithNull, "economic:others");
      expect(othersResult).toHaveLength(1);
    });
  });
});
