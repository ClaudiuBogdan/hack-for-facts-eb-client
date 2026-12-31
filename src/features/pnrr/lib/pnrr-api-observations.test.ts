import { describe, expect, it } from "vitest";
import { pnrrDashboardObservationSchema, type PnrrDashboardObservation } from "@/schemas/pnrr-live";
import {
  buildBeneficiaryPage,
  buildCsv,
  buildPnrrWorkerModelFromApiSnapshot,
  findPnrrProject,
} from "../workers/pnrr-query-model";
import {
  computeAggregates,
  filterProjects,
  filterProjectsBySearch,
  normalizePnrrApiObservation,
  processPnrrApiObservations,
} from "./data-transform";
import { makeFixtureSnapshot, makeObservation } from "./pnrr-api-snapshot.fixture";

describe("API observations in the dashboard's query model", () => {
  it("maps the approved fields: EU contribution, progress as percent, typed dates", () => {
    const record = normalizePnrrApiObservation(
      makeObservation({ commitmentDate: "2023-05-10T00:00:00Z" }),
    );

    expect(record).toMatchObject({
      id: "snapshot-20261015:obs-1",
      projectKey: "project-1",
      engagementId: "1001",
      title: "Reabilitare spital",
      listedFundingRon: 1_000_000,
      sourceValueRon: 1_000_000,
      totalValueRon: 1_500_000,
      nationalContributionRon: 300_000,
      techProgress: 50,
      finProgress: 40,
      status: "mid-progress",
      commitmentDate: "2023-05-10",
      componentCode: "C12",
      measureFullCode: "C12-I1",
      cri: "MS",
      criName: "Ministerul Sănătății",
      fundingSource: "grant",
      county: "București",
    });
  });

  it("keeps a missing ratio missing, distinct from a reported zero", () => {
    const missing = normalizePnrrApiObservation(
      makeObservation({
        physicalProgressRatio: null,
        financialProgressRatio: null,
        status: null,
      }),
    );
    const zero = normalizePnrrApiObservation(
      makeObservation({ physicalProgressRatio: 0, financialProgressRatio: 0 }),
    );
    const stageOnly = normalizePnrrApiObservation(
      makeObservation({
        physicalProgressRatio: null,
        status: "ÎN IMPLEMENTARE (sub 30%)",
      }),
    );

    expect(missing.techProgress).toBeNull();
    expect(missing.finProgress).toBeNull();
    expect(missing.status).toBe("unknown");
    expect(zero.techProgress).toBe(0);
    expect(zero.finProgress).toBe(0);
    expect(zero.status).toBe("not-started");
    expect(stageOnly.techProgress).toBe("under-30-reported");
  });

  it("groups records by the server project key and keeps that id when a filter regroups them", () => {
    const { observations } = makeFixtureSnapshot();
    const { projects, meta } = processPnrrApiObservations(observations);
    const project1 = projects.find((project) => project.id === "key:project-1");

    expect(meta).toEqual({ projectCount: 3, projectRecordCount: 4 });
    expect(project1?.recordCount).toBe(2);
    expect(project1?.listedFundingRon).toBe(1_250_000);

    // A filter that keeps only the loan record regroups a subset of project-1.
    const loanOnly = filterProjectsBySearch(projects, {
      fundingSources: ["loan"],
      counties: ["București"],
    });
    expect(loanOnly.map((project) => project.id)).toEqual(["key:project-1"]);
    expect(loanOnly[0]?.listedFundingRon).toBe(250_000);
    expect(computeAggregates(loanOnly).projectCount).toBe(1);
  });

  it("takes finished from the ministry's state, for the whole project, and tells missing from partial reporting", () => {
    const rows = [
      makeObservation({ projectKey: "a", physicalProgressRatio: 1, status: "ÎN IMPLEMENTARE", financialProgressRatio: null }),
      makeObservation({ projectKey: "b", physicalProgressRatio: 0.6, status: "FINALIZAT", financialProgressRatio: null }),
      makeObservation({ projectKey: "c", physicalProgressRatio: 1, status: "FINALIZAT", financialProgressRatio: 0, measureCode: "I9" }),
      makeObservation({ projectKey: "c", physicalProgressRatio: 1, status: "ÎN IMPLEMENTARE", financialProgressRatio: null }),
    ].map((row, i) => ({ ...row, sourceObservationId: String(i) }));
    const { projects } = processPnrrApiObservations(rows);
    expect(computeAggregates(projects)).toMatchObject({
      projectCount: 3,
      completedCount: 1,
      markedCompleteCount: 1,
      noFinancialProgressCount: 2,
      missingFinProgressCount: 3,
    });
    // The filter counts as the headline does, and still does when a filter leaves only the finished record of project c.
    expect(computeAggregates(filterProjectsBySearch(projects, { measures: ["C12.I9.grant"] }))).toMatchObject({ projectCount: 1, completedCount: 0, markedCompleteCount: 0 });
    expect(filterProjects(projects, { progressCategories: ["completed"] }).map((project) => project.projectKey)).toEqual(["b"]);
    expect(computeAggregates(processPnrrApiObservations([rows[1]]).projects).markedCompleteCount).toBe(1);
    expect(computeAggregates(processPnrrApiObservations([rows[0]]).projects).markedCompleteCount).toBe(0);
  });

  it("puts every project on one step of the filter, so that the steps add up", () => {
    const observation = (projectKey: string, sourceObservationId: string, ratio: number, status = "ÎN IMPLEMENTARE") =>
      makeObservation({ projectKey, sourceObservationId, physicalProgressRatio: ratio, status });
    const { projects } = processPnrrApiObservations([
      observation("apart", "1", 0),
      { ...observation("apart", "2", 0.8), measureCode: "I9" },
      observation("half finished", "3", 1, "FINALIZAT"),
      observation("half finished", "4", 1),
      observation("advanced", "5", 0.75),
      observation("advanced", "6", 1),
      observation("finished", "7", 0.4, "FINALIZAT"),
    ]);
    const keys = (step: "completed" | "advanced" | "mid" | "under30" | "in-implementation" | "not-started" | "mixed" | "unknown") =>
      filterProjectsBySearch(projects, { progressCategories: [step] }).map((project) => project.projectKey);

    expect(keys("mixed")).toEqual(["apart", "half finished"]);
    expect(keys("advanced")).toEqual(["advanced"]);
    expect(keys("completed")).toEqual(["finished"]);
    // Another filter leaves one record of the first project; it stays where it was.
    const oneMeasure = (step: "mixed" | "advanced") => filterProjectsBySearch(projects, { progressCategories: [step], measures: ["C12.I9.grant"] });
    expect([oneMeasure("mixed").length, oneMeasure("advanced").length]).toEqual([1, 0]);
    expect((["mid", "under30", "in-implementation", "not-started", "unknown"] as const).flatMap(keys)).toEqual([]);
  });

  it("makes no percentage of a finished state: without one there is none, and no comparison rests on it", () => {
    const row = { status: "FINALIZAT", physicalProgressRatio: null, financialProgressRatio: 0.421, euContributionRon: "20000000" };
    const { projects } = processPnrrApiObservations([makeObservation(row)]);

    expect(projects[0]).toMatchObject({ techProgress: null, finProgress: 42.1, markedComplete: true, comparisons: [] });
    expect(computeAggregates(projects)).toMatchObject({ markedCompleteCount: 1, completedCount: 1 });
  });

  it("compares no record that only repeats another, and holds the end date against the list's day", () => {
    const late = { physicalProgressRatio: 0, financialProgressRatio: null, status: "ÎN IMPLEMENTARE (sub 30%)", endDate: "2026-10-14" };
    const compared = (overrides: Partial<PnrrDashboardObservation>) => normalizePnrrApiObservation({ ...makeObservation(late), ...overrides }).comparisons;

    expect(compared({})).toEqual(["low-after-end"]);
    expect(compared({ snapshotDate: "2026-10-14" })).toEqual([]);
    expect(compared({ status: "FINALIZAT" })).toEqual([]);
    expect(compared({ repeatsObservationId: "obs-0" })).toEqual([]);
  });

  it("derives no identity from masked beneficiary fields", () => {
    const masked = makeObservation({
      projectKey: "masked-a",
      sourceObservationId: "obs-a",
      commitmentBusinessId: null,
      contractTitle: "Same title",
      beneficiaryCui: null,
      beneficiaryName: null,
    });
    const otherMasked = makeObservation({
      ...masked,
      projectKey: "masked-b",
      sourceObservationId: "obs-b",
    });
    const { projects } = processPnrrApiObservations([masked, otherMasked]);

    // Same title, same (absent) CUI: still two projects, kept apart by key.
    expect(projects.map((project) => project.id).sort()).toEqual([
      "key:masked-a",
      "key:masked-b",
    ]);
    // And two beneficiary rows, not one merged "unnamed beneficiary".
    expect(buildBeneficiaryPage(projects, {}).totalCount).toBe(2);
  });

  describe("the cloud project listed under two measures", () => {
    const pair = (second: Partial<PnrrDashboardObservation> = {}) => {
      const row = {
        contractTitle: "Migrarea aplicațiilor în cloud",
        componentCode: "C7",
        euContributionRon: "627154309.33",
        totalValueRon: "758852781.51",
      };
      return processPnrrApiObservations([
        makeObservation({ ...row, projectKey: "cloud-i2", sourceObservationId: "i2", commitmentBusinessId: "3251628936", measureCode: "I2" }),
        makeObservation({ ...row, projectKey: "cloud-i17", sourceObservationId: "i17", commitmentBusinessId: "3129458142", measureCode: "I17", ...second }),
        makeObservation({ ...row, projectKey: "other", sourceObservationId: "o", commitmentBusinessId: "1001" }),
      ]).projects;
    };
    const marks = (projects: ReturnType<typeof pair>) => projects.map((project) => project.possibleDuplicateMeasure);

    it("names the other measure on each, and counts both", () => {
      expect(marks(pair())).toEqual(["C7-I17", "C7-I2", undefined]);
      expect(computeAggregates(pair())).toMatchObject({ projectCount: 3, rawTotalValue: 3 * 627_154_309.33 });
    });

    it.each([
      ["another amount", { euContributionRon: "627154309.00" }],
      ["another total", { totalValueRon: "1.00" }],
      ["another VAT", { vatRon: "1.00" }],
      ["another national contribution", { nationalPublicValueRon: "1.00" }],
      ["another ineligible amount", { ineligibleValueRon: "1.00" }],
      ["another title", { contractTitle: "Altul" }],
      ["only one of them", { commitmentBusinessId: "2002" }],
    ])("marks neither with %s", (_name, second) => {
      expect(marks(pair(second))).toEqual([undefined, undefined, undefined]);
    });
  });

  it("adds up a contract listed twice only once, and still shows both rows", () => {
    const row = {
      projectKey: "project-a7",
      commitmentBusinessId: "3239556054",
      vatRon: "1119214525.65",
    };
    const observations = [
      makeObservation({
        ...row,
        sourceObservationId: "obs-a7",
        totalValueRon: "7064254626.16",
        euContributionRon: "5323694540.96",
      }),
      {
        ...makeObservation({
          ...row,
          sourceObservationId: "obs-a7-repeat",
          totalValueRon: "7063254626.16",
          euContributionRon: "2026586800.00",
        }),
        repeatsObservationId: "obs-a7",
      },
    ].map((observation) => pnrrDashboardObservationSchema.parse(observation));

    const { projects } = processPnrrApiObservations(observations);
    const aggregates = computeAggregates(projects);

    expect(projects).toHaveLength(1);
    expect(projects[0].listedFundingTotalRon).toBe(5_323_694_540.96);
    expect(projects[0].records?.map((record) => record.sourceValueRon)).toEqual([
      5_323_694_540.96, 2_026_586_800,
    ]);
    expect(aggregates.rawTotalValue).toBe(5_323_694_540.96);
    expect(aggregates.repeatedContract).toEqual({
      engagementId: "3239556054",
      projectId: projects[0].id,
      totalValueRon: 7_064_254_626.16,
      vatValueRon: 1_119_214_525.65,
      countedRon: 5_323_694_540.96,
      leftOutRon: 2_026_586_800,
    });
    expect(buildCsv(projects, {}, "release-1")).toContain(",5323694540.96,");

    // An API that does not mark the row: both rows count, and nothing is explained.
    const unmarked = processPnrrApiObservations(
      observations.map((observation) => ({ ...observation, repeatsObservationId: undefined })),
    ).projects;
    expect(computeAggregates(unmarked)).toMatchObject({ rawTotalValue: 7_350_281_340.96, repeatedContract: null });
    expect(buildCsv(unmarked, {}, "release-1")).toContain(",7350281340.96,");

    // The note tells this contract's story: not without its counted row, and not about another contract.
    const repeat = projects[0].records![1];
    expect(computeAggregates([repeat])).toMatchObject({ rawTotalValue: 0, repeatedContract: null });
    const others = projects[0].records!.map((record) => ({ ...record, engagementId: "1001" }));
    expect(computeAggregates(others)).toMatchObject({ rawTotalValue: 5_323_694_540.96, repeatedContract: null });
  });

  it("builds a release model whose figures come from MIPE listed values and program totals", () => {
    const snapshot = makeFixtureSnapshot();
    const model = buildPnrrWorkerModelFromApiSnapshot(snapshot);

    expect(model.projectCount).toBe(3);
    expect(model.indicators).toMatchObject({
      allocatedTotalEur: 21_410_527_592.99,
      receivedFromEuEur: 10_100_000_000,
      // Withheld by the release: missing, not zero.
      paidTotalEur: null,
      projectCount: 21710,
    });
    // No ORDS fact in the snapshot: the payments source is unavailable.
    expect(model.beneficiaryPayments).toEqual([]);
    expect(model.paymentCapability).toBe("degraded");
    expect(model.capabilityReasonCodes).not.toContain(
      "legacy_unversioned_fileset",
    );
    expect(findPnrrProject(model, "key:project-2")?.title).toBe(
      "Pistă de biciclete",
    );
  });
});
