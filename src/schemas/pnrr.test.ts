import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  PNRR_BENEFICIARY_TYPE_VALUES,
  PNRR_COMPARISON_VALUES,
  PNRR_ENTITY_TYPE_VALUES,
  PNRR_FUNDING_SOURCE_VALUES,
  PNRR_PROGRESS_CATEGORY_VALUES,
  PnrrProjectSortBySchema,
  PnrrSearchSchema,
  cleanPnrrSearch,
  parsePnrrPageSearch,
  parsePnrrSearch,
  parsePnrrSearchString,
} from "./pnrr";

describe("pnrr search schema", () => {
  it("omits default search state from the canonical URL search", () => {
    expect(
      parsePnrrSearch({
        view: "overview",
        excludeMicro: false,
        granularity: "county",
        includeNational: true,
        sortBy: "value",
        sortOrder: "desc",
        page: "1",
        pageSize: "25",
      }),
    ).toEqual({});
  });

  it("keeps only non-default values and trims text filters", () => {
    expect(
      cleanPnrrSearch({
        view: "map",
        search: "  autostrada  ",
        granularity: "uat",
        sortBy: "component",
        sortOrder: "asc",
        beneficiarySortBy: "component",
        beneficiarySortOrder: "asc",
        beneficiaryPage: 3,
        page: 2,
        pageSize: 50,
        components: [],
        counties: ["Cluj"],
        excludeMicro: true,
      }),
    ).toEqual({
      view: "map",
      search: "autostrada",
      granularity: "uat",
      sortBy: "component",
      sortOrder: "asc",
      beneficiarySortBy: "component",
      beneficiarySortOrder: "asc",
      beneficiaryPage: 3,
      page: 2,
      pageSize: 50,
      counties: ["Cluj"],
      excludeMicro: true,
    });
  });

  it("keeps map viewport only when all coordinates are present", () => {
    expect(cleanPnrrSearch({ mapLat: 45.9, mapLng: 24.9 })).toEqual({});
    expect(cleanPnrrSearch({ mapLat: 45.9, mapLng: 24.9, mapZoom: 7 })).toEqual(
      {
        mapLat: 45.9,
        mapLng: 24.9,
        mapZoom: 7,
      },
    );
  });

  it("parses the current URL search before removing defaults", () => {
    expect(
      parsePnrrSearchString(
        "?view=map&components=%5B%22C1%22%5D&granularity=county&page=1&pageSize=25",
      ),
    ).toEqual({
      view: "map",
      components: ["C1"],
    });
  });

  it("keeps at most 512 characters of the project and beneficiary searches", () => {
    const parsed = parsePnrrSearch({
      search: "a".repeat(600),
      beneficiarySearch: "b".repeat(513),
    });
    expect(parsed.search).toBe("a".repeat(512));
    expect(parsed.beneficiarySearch).toBe("b".repeat(512));
    expect(
      parsePnrrSearchString(`?search=${"c ".repeat(1000)}`).search,
    ).toHaveLength(511);
  });

  it("keeps primitive-looking text search values as strings", () => {
    expect(parsePnrrSearchString("?search=2024&excludeMicro=true")).toEqual({
      search: "2024",
      excludeMicro: true,
    });
  });

  it("keeps a supported language when canonicalizing a dashboard link", () => {
    expect(parsePnrrSearchString("?lang=en&view=projects&page=1")).toEqual({
      lang: "en",
      view: "projects",
    });
    expect(parsePnrrSearchString("?lang=other&view=projects")).toEqual({
      view: "projects",
    });
  });

  it("keeps currency in canonical URL search state", () => {
    expect(parsePnrrSearchString("?currency=EUR")).toEqual({
      currency: "EUR",
    });
  });

  it("reads a router-quoted CUI as search text on repeated navigation", () => {
    const encoded = new URLSearchParams({ search: JSON.stringify("11054529") })
    expect(parsePnrrSearchString(encoded.toString()).search).toBe("11054529")
    expect(parsePnrrSearchString("?search=11054529").search).toBe("11054529")
  });

  it("keeps only the established dashboard views", () => {
    expect(
      ["overview", "projects", "anomalies", "map", "beneficiaries"].map(
        (view) => parsePnrrSearch({ view }).view ?? "overview",
      ),
    ).toEqual(["overview", "projects", "anomalies", "map", "beneficiaries"]);
    expect(() => parsePnrrSearch({ view: "advanced" })).toThrow();
  });

  it("drops a value the page cannot read, and keeps the rest", () => {
    expect(parsePnrrPageSearch({ view: "advanced", search: "drum" })).toEqual({ view: undefined, search: "drum" });
    expect(parsePnrrSearchString("?view=advanced&search=drum", parsePnrrPageSearch)).toEqual({ view: undefined, search: "drum" });
    expect(parsePnrrPageSearch({ view: "map" })).toEqual({ view: "map" });
  });

  it("keeps beneficiary table sort state in the canonical URL search state", () => {
    expect(
      parsePnrrSearchString(
        "?view=beneficiaries&beneficiarySortBy=component&beneficiarySortOrder=asc&beneficiaryPage=4",
      ),
    ).toEqual({
      view: "beneficiaries",
      beneficiarySortBy: "component",
      beneficiarySortOrder: "asc",
      beneficiaryPage: 4,
    });
  });

  it("normalizes UAT filter identifiers and drops untrusted names", () => {
    expect(
      parsePnrrSearchString(
        "?view=projects&uatSiruta=%22147358%22&uatName=Orasul+Brosteni234",
      ),
    ).toEqual({
      view: "projects",
      uatSiruta: "147358",
    });
  });

  it("keeps project panel state in canonical URL search state", () => {
    expect(
      parsePnrrSearchString(
        "?view=projects&panel=project&panelProjectId=project-1&page=2",
      ),
    ).toEqual({
      view: "projects",
      panel: "project",
      panelProjectId: "project-1",
      page: 2,
    });
  });

  it("keeps map UAT panel state with map viewport coordinates", () => {
    expect(
      parsePnrrSearchString(
        "?view=map&granularity=uat&panel=map-uat&panelUatSiruta=123&panelUatName=Fake&panelProjectId=project-1&mapLat=44.9&mapLng=26.8&mapZoom=10",
      ),
    ).toEqual({
      view: "map",
      granularity: "uat",
      panel: "map-uat",
      panelUatSiruta: "123",
      panelProjectId: "project-1",
      mapLat: 44.9,
      mapLng: 26.8,
      mapZoom: 10,
    });
  });

  it("normalizes JSON-encoded panel identifiers", () => {
    expect(
      parsePnrrSearchString(
        "?panel=map-uat&panelUatSiruta=%22147358%22&panelUatName=Fake",
      ),
    ).toEqual({
      panel: "map-uat",
      panelUatSiruta: "147358",
    });
  });

  it("keeps map county panel state by county code only", () => {
    expect(
      parsePnrrSearchString(
        "?panel=map-county&panelCountyCode=il&panelCounty=Fake&panelProjectId=project-1",
      ),
    ).toEqual({
      panel: "map-county",
      panelCountyCode: "IL",
      panelProjectId: "project-1",
    });
  });

  it.each([
    "?view=anomalies&panel=anomaly-info&panelSignalKind=risk&panelSignalType=large-low-progress",
    `?view=anomalies&onlyAnomalies=true&anomalyTypes=${encodeURIComponent('["financial-overrun"]')}&dataQualitySignalTypes=${encodeURIComponent('["duplicate-conflict"]')}`,
  ])("opens the whole tab from a link to an old signal: %s", (link) => {
    const search = parsePnrrSearchString(link, parsePnrrPageSearch);
    expect(cleanPnrrSearch(search)).toEqual({ view: "anomalies" });
  });

  it("is described to assistants as it is", () => {
    const { properties } = JSON.parse(readFileSync("public/ai/pnrr-parameters.json", "utf8"));

    expect(Object.keys(properties).filter((key) => !(key in PnrrSearchSchema.shape))).toEqual([]);
    expect(properties.comparisons.items.enum).toEqual([...PNRR_COMPARISON_VALUES]);
    for (const [key, values] of [
      ["progressCategories", PNRR_PROGRESS_CATEGORY_VALUES],
      ["entityTypes", PNRR_ENTITY_TYPE_VALUES],
      ["beneficiaryTypes", PNRR_BENEFICIARY_TYPE_VALUES],
      ["fundingSources", PNRR_FUNDING_SOURCE_VALUES],
    ] as const) {
      expect([key, [...properties[key].items.enum].sort()]).toEqual([key, [...values].sort()]);
    }
    expect([...properties.sortBy.enum].sort()).toEqual([...PnrrProjectSortBySchema.options].sort());
  });

  it.each([
    ["progressCategories=completed&counties=Cluj", { progressCategories: ["completed"], counties: ["Cluj"] }],
    ["uatSirutas=54975", { uatSirutas: ["54975"] }],
    [`beneficiaryTypes=${encodeURIComponent('["x"]')}&components=C7`, { components: ["C7"] }],
  ])("reads a list, or one value by itself, and drops a list it cannot read: %s", (link, expected) => {
    expect(cleanPnrrSearch(parsePnrrPageSearch(Object.fromEntries([...new URLSearchParams(link)].map(([key, value]) => [key, value.startsWith("[") ? JSON.parse(value) : /^\d+$/.test(value) ? Number(value) : value]))))).toEqual(expected);
  });

  it("drops a list with a value it does not know, from the page and from its address", () => {
    // The key has to go from the address too, or the router gives the unread value back.
    for (const key of ["comparisons", "entityTypes", "progressCategories"]) {
      for (const value of ["bogus", '["bogus"]', "[]"]) {
        expect(parsePnrrSearchString(`?${key}=${encodeURIComponent(value)}`, parsePnrrPageSearch)).toHaveProperty(key, undefined);
      }
    }
    // One good value beside a bad one: the whole list goes, or the page would answer another question than the address asks.
    for (const [key, value] of [["entityTypes", '["private","bogus"]'], ["comparisons", '["over-100-paid","bogus"]']] as const) {
      expect(parsePnrrSearchString(`?${key}=${encodeURIComponent(value)}`, parsePnrrPageSearch)).toHaveProperty(key, undefined);
    }
  });

  it("removes invalid panel state without the required identifier", () => {
    expect(
      parsePnrrSearchString("?panel=beneficiary&panelBeneficiaryName=Name"),
    ).toEqual({});
  });

  it("keeps national as a detailed beneficiary type filter", () => {
    expect(
      parsePnrrSearchString("?beneficiaryTypes=%5B%22national%22%5D"),
    ).toEqual({
      beneficiaryTypes: ["national"],
    });
  });

  it("drops unsupported entity types from canonical URL state", () => {
    expect(parsePnrrSearchString("?entityTypes=%5B%22national%22%5D")).toEqual(
      {},
    );
    expect(
      parsePnrrSearchString(
        "?entityTypes=%5B%22private%22%2C%22national%22%5D",
      ),
    ).toEqual({
      entityTypes: ["private"],
    });
  });
});
