import { beforeEach, describe, expect, it, vi } from "vitest";
import { graphqlQuery } from "@/lib/graphql/graphql-client";
import { fetchEntityIdentity } from "./entity-identity";
vi.mock("@/lib/graphql/graphql-client", () => ({ graphqlQuery: vi.fn() }));
const territory = {
  id: 1,
  level: "uat",
  kind: "municipality",
  territoryKey: "siruta:54975",
  parentId: null,
  nutsCode: null,
  name: "Cluj-Napoca",
  countyCode: "CJ",
  countyName: "Cluj",
  sirutaCode: "54975",
  population: null,
};
beforeEach(() => vi.resetAllMocks());
describe("canonical entity identity independent of fiscal reads", () => {
  it("reads only kernel identity fields anonymously and preserves nullable population", async () => {
    vi.mocked(graphqlQuery).mockResolvedValue({
      entity: { cui: "123", organization: { name: "Entity" }, reference: { cui: "123", isUat: false }, budget: null, territory },
    });
    const signal = new AbortController().signal;
    await expect(fetchEntityIdentity("123", signal)).resolves.toMatchObject({
      cui: "123",
      name: "Entity",
      uat: {
        id: 1,
        territory_key: "siruta:54975",
        siruta_code: 54975,
        population: null,
      },
    });
    const [query, variables, options] = vi.mocked(graphqlQuery).mock.calls[0];
    // Of the budget, only whether there is one.
    expect(query).toContain("budget { presence reportType }");
    expect(query).not.toMatch(/\b(normalization|latestCompleteYear)\b/);
    expect(variables).toEqual({ cui: "123" });
    expect(options).toEqual({ auth: "none", signal });
  });
  it("uses the selected year's annual value on independent tabs and clears stale population", async () => {
    const annualPopulation = { territoryId: 1, year: 2021, population: "259084", metadata: null };
    vi.mocked(graphqlQuery)
      .mockResolvedValueOnce({ entity: { cui: "123", organization: null, reference: { cui: "123", isUat: false }, budget: null, territory: { ...territory, population: 999999 }, annualPopulation } })
      .mockResolvedValueOnce({ entity: { cui: "123", organization: null, reference: { cui: "123", isUat: false }, budget: null, territory: { ...territory, population: 999999 }, annualPopulation: null } });
    await expect(fetchEntityIdentity("123", undefined, 2021)).resolves.toMatchObject({
      uat: { population: 259084 }, annualPopulation: { year: 2021, population: 259084 }, is_territorial_executive: true,
    });
    expect(vi.mocked(graphqlQuery).mock.calls[0][1]).toEqual({ cui: "123", populationYear: 2021, includePopulation: true });
    await expect(fetchEntityIdentity("123", undefined, 2016)).resolves.toMatchObject({
      uat: { population: null }, annualPopulation: null, is_territorial_executive: false,
    });
  });
  it("says which institution is a city hall", async () => {
    const answer = (reference: object | null) => ({ entity: { cui: "123", organization: null, reference, budget: { presence: true, reportType: null }, territory: null } });
    vi.mocked(graphqlQuery)
      .mockResolvedValueOnce(answer({ cui: "123", isUat: true }))
      .mockResolvedValueOnce(answer({ cui: "123", isUat: false }))
      .mockResolvedValueOnce(answer(null));
    expect((await fetchEntityIdentity("123"))?.is_uat).toBe(true);
    expect(vi.mocked(graphqlQuery).mock.calls[0][0]).toContain("reference { cui isUat }");
    expect((await fetchEntityIdentity("123"))?.is_uat).toBe(false);
    expect((await fetchEntityIdentity("123"))?.is_uat).toBe(false);
  });
  it("says which report the institution makes, as the budget view reads it", async () => {
    const made = async (reportType: string | null) => {
      vi.mocked(graphqlQuery).mockResolvedValueOnce({ entity: { cui: "123", organization: null, reference: null, budget: { presence: true, reportType }, territory: null } });
      return (await fetchEntityIdentity("123"))?.entity_report_type;
    };
    expect(await made("EXECUTION_AGG_PRINCIPAL")).toBe("PRINCIPAL_AGGREGATED");
    expect(await made("EXECUTION_AGG_SECONDARY")).toBe("SECONDARY_AGGREGATED");
    expect(await made("EXECUTION_DETAILED")).toBe("DETAILED");
    expect(await made(null)).toBe("DETAILED");
  });
  it("distinguishes missing entity from missing geographic anchor", async () => {
    vi.mocked(graphqlQuery)
      .mockResolvedValueOnce({ entity: null })
      .mockResolvedValueOnce({
        entity: { cui: "123", organization: null, reference: { cui: "123", isUat: false }, budget: null, territory: null },
      });
    await expect(fetchEntityIdentity("123")).resolves.toBeNull();
    await expect(fetchEntityIdentity("123")).resolves.toEqual({
      cui: "123",
      name: "123",
      is_uat: false,
      uat: null,
    });
  });
  it("knows only institutions: on the public list, or reporting a budget", async () => {
    const code = { cui: "123", organization: { name: "Named" }, reference: null, territory: null };
    vi.mocked(graphqlQuery)
      .mockResolvedValueOnce({ entity: { ...code, budget: { presence: false, reportType: null } } })
      .mockResolvedValueOnce({ entity: { ...code, budget: { presence: true, reportType: "EXECUTION_DETAILED" } } });
    await expect(fetchEntityIdentity("123")).resolves.toBeNull();
    await expect(fetchEntityIdentity("123")).resolves.toMatchObject({ cui: "123", name: "Named" });
  });
  it("rejects response identity drift and incomplete geography", async () => {
    vi.mocked(graphqlQuery)
      .mockResolvedValueOnce({
        entity: { cui: "456", organization: null, reference: { cui: "456", isUat: false }, budget: null, territory: null },
      })
      .mockResolvedValueOnce({
        entity: { cui: "123", organization: null, reference: { cui: "123", isUat: false }, budget: null, territory: {} },
      });
    await expect(fetchEntityIdentity("123")).rejects.toThrow(
      "identity mismatch",
    );
    await expect(fetchEntityIdentity("123")).rejects.toThrow();
  });
  it("propagates read failures rather than inventing an empty identity", async () => {
    vi.mocked(graphqlQuery).mockRejectedValue(new Error("offline"));
    await expect(fetchEntityIdentity("123")).rejects.toThrow("offline");
  });
  it("never requests malformed identifiers or an aborted read", async () => {
    await expect(fetchEntityIdentity("123abc")).rejects.toThrow(
      "Invalid entity CUI",
    );
    const controller = new AbortController();
    controller.abort();
    await expect(
      fetchEntityIdentity("123", controller.signal),
    ).rejects.toThrow();
    expect(graphqlQuery).not.toHaveBeenCalled();
  });
});
