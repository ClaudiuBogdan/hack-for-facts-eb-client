import { getPeriodLabels } from "@/lib/period-utils";
import { functionalChapterOf } from "@/lib/functional-chapter";
import { AnnualPopulationSchema } from './annual-population';
import {
  EntityTerritorySchema as TerritorySchema,
  isInstitution,
  mapEntityTerritory,
} from "./entity-identity";
import { z } from "zod";

import { graphqlQuery } from "@/lib/graphql/graphql-client";
import {
  resolveAppliedNormalization,
  type BudgetNormalizationCaveats,
  type NormalizationOptions,
} from "@/lib/normalization";
import type { AnalyticsSeries } from "@/schemas/charts";
import type { ExecutionGqlReportType, GqlReportType, ReportPeriodInput } from "@/schemas/reporting";
import { toReportTypeValue, YEAR_MONTH_PERIOD } from "@/schemas/reporting";

import type {
  EntityDetailsData,
  EntityRoutingSummary,
  ExecutionLineItem,
  FundingSourceOption,
  ReportConnection,
  ReportNode,
  ReportsFilterInput,
} from "./entities";

const BudgetReportTypeSchema = z.enum([
  "EXECUTION_DETAILED",
  "EXECUTION_AGG_PRINCIPAL",
  "EXECUTION_AGG_SECONDARY",
]);

type BudgetReportType = z.infer<typeof BudgetReportTypeSchema>;

export type BudgetNormalization =
  "TOTAL" | "TOTAL_EURO" | "PER_CAPITA" | "PER_CAPITA_EURO" | "PERCENT_GDP";

export const MoneySchema = z
  .union([z.string(), z.number()])
  .transform((value, context) => {
    const amount = Number(value);
    if (!Number.isFinite(amount)) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Expected a finite monetary value",
      });
      return z.NEVER;
    }
    return amount;
  });

const EntityMetadataResponseSchema = z.object({
  entity: z
    .object({
      cui: z.string(),
      annualPopulation: AnnualPopulationSchema.nullable().optional(),
      organization: z.object({ name: z.string() }).nullable(),
      territory: TerritorySchema.nullable(),
      reference: z
        .object({
          name: z.string(),
          address: z.string().nullable(),
          entityType: z.string().nullable(),
          isUat: z.boolean(),
          isTerritorialExecutive: z.boolean(),
          defaultReportType: z.string().nullable(),
          // Optional: recorded fixtures and mocks predate it (nothing is then said of who stands above).
          parents: z.object({ cui1: z.string().nullable(), cui2: z.string().nullable() }).nullish(),
          territory: TerritorySchema.nullable(),
        })
        .nullable(),
      budget: z
        .object({
          presence: z.boolean(),
          reportType: BudgetReportTypeSchema.nullable(),
          // Optional: recorded fixtures and mocks predate it (the partial-year rule then falls back to the calendar).
          latestCompleteYear: z.number().int().nullish(),
        })
        .nullable(),
      // A side of the costs the page has no words for is no line, never a failed page.
      courtCostsCounterpart: z.object({ cui: z.string(), name: z.string(), holds: z.enum(["STAFF_COSTS", "OTHER_COSTS"]) }).nullish().catch(null),
    })
    .nullable(),
});

const BudgetSeriesPointSchema = z.object({
  periodLabel: z.string(),
  amount: MoneySchema,
});

const BudgetSummaryPointSchema = z.object({
  mainCreditorCui: z.string().nullable(),
  year: z.number().int(),
  month: z.number().int().nullable(),
  quarter: z.number().int().nullable(),
  totalIncome: MoneySchema,
  totalExpense: MoneySchema,
  budgetBalance: MoneySchema,
});

const EntityBudgetSummaryResponseSchema = z.object({
  summary: z.array(BudgetSummaryPointSchema),
});
const EntityBudgetSeriesResponseSchema = z.object({
  totalIncome: z.array(BudgetSeriesPointSchema),
  totalExpense: z.array(BudgetSeriesPointSchema),
  budgetBalance: z.array(BudgetSeriesPointSchema),
});

const ENTITY_METADATA_QUERY = /* GraphQL */ `
  query GetEntityMetadata($cui: CUI!, $populationYear: Int!) {
    entity(cui: $cui) {
      cui
      annualPopulation(year: $populationYear) {
        territoryId year population
        metadata { sourceYearMin sourceYearMax maxCarryAge carriedCount provisionalCount sourceUrl }
      }
      organization {
        name
      }
      territory {
        id
        level
        kind
        territoryKey
        parentId
        nutsCode
        name
        countyCode
        countyName
        sirutaCode
        population
      }
      reference {
        name
        address
        entityType
        isUat
        isTerritorialExecutive
        defaultReportType
        parents { cui1 cui2 }
        territory {
          id
          level
          kind
          territoryKey
          parentId
          nutsCode
          name
          countyCode
          countyName
          sirutaCode
          population
        }
      }
      budget {
        presence
        reportType
        latestCompleteYear
      }
      courtCostsCounterpart { cui name holds }
    }
  }
`;

const ENTITY_BUDGET_QUERY = /* GraphQL */ `
  query GetEntityBudget(
    $cui: CUI!
    $mainCreditorCui: CUI
    $reportType: BudgetReportType!
    $frequency: BudgetFrequency!
    $summaryYearFrom: Int
    $summaryYearTo: Int
    $normalization: BudgetNormalization!
    $normalized: Boolean!
    $currency: BudgetCurrency!
    $inflationAdjusted: Boolean!
  ) {
    summary: budgetEntitySummary(
      cui: $cui
      reportType: $reportType
      frequency: $frequency
      yearFrom: $summaryYearFrom
      yearTo: $summaryYearTo
    ) @skip(if: $normalized) {
      mainCreditorCui
      year
      month
      quarter
      totalIncome
      totalExpense
      budgetBalance
    }
    totalIncome: budgetTimeseries(
      cui: $cui
      mainCreditorCui: $mainCreditorCui
      reportType: $reportType
      metric: INCOME
      frequency: $frequency
      yearFrom: $summaryYearFrom
      yearTo: $summaryYearTo
      normalization: $normalization
      currency: $currency
      inflationAdjusted: $inflationAdjusted
    ) @include(if: $normalized) {
      periodLabel
      amount
    }
    totalExpense: budgetTimeseries(
      cui: $cui
      mainCreditorCui: $mainCreditorCui
      reportType: $reportType
      metric: EXPENSE
      frequency: $frequency
      yearFrom: $summaryYearFrom
      yearTo: $summaryYearTo
      normalization: $normalization
      currency: $currency
      inflationAdjusted: $inflationAdjusted
    ) @include(if: $normalized) {
      periodLabel
      amount
    }
    budgetBalance: budgetTimeseries(
      cui: $cui
      mainCreditorCui: $mainCreditorCui
      reportType: $reportType
      metric: BALANCE
      frequency: $frequency
      yearFrom: $summaryYearFrom
      yearTo: $summaryYearTo
      normalization: $normalization
      currency: $currency
      inflationAdjusted: $inflationAdjusted
    ) @include(if: $normalized) {
      periodLabel
      amount
    }
  }
`;

const LATEST_EXECUTION_MONTH_QUERY = /* GraphQL */ `
  query GetEntityLatestExecutionMonth(
    $cui: CUI!
    $reportType: BudgetReportType!
    $mainCreditorCui: CUI
  ) {
    budgetTimeseries(
      cui: $cui
      reportType: $reportType
      mainCreditorCui: $mainCreditorCui
      frequency: MONTH
      metric: INCOME
      normalization: TOTAL
    ) {
      periodLabel
    }
  }
`;

const ExecutionMonthResponseSchema = z.object({
  budgetTimeseries: z.array(
    z.object({ periodLabel: z.string().regex(YEAR_MONTH_PERIOD) }).nullable().catch(null),
  ),
});

/** Published months include declared zeros. The report registry can advance before the figures do. */
export async function fetchLatestExecutionMonth(
  params: {
    readonly cui: string;
    readonly reportType: ExecutionGqlReportType;
    readonly mainCreditorCui?: string;
  },
  signal?: AbortSignal,
): Promise<string | null> {
  const raw = await graphqlQuery<unknown>(
    LATEST_EXECUTION_MONTH_QUERY,
    {
      cui: params.cui,
      reportType: toBudgetReportType(params.reportType),
      ...(params.mainCreditorCui ? { mainCreditorCui: params.mainCreditorCui } : {}),
    },
    { operationName: "entity-latest-execution-month", auth: "none", signal },
  );
  const response = ExecutionMonthResponseSchema.safeParse(raw);
  if (!response.success) return null;

  let latest: string | null = null;
  for (const point of response.data.budgetTimeseries) {
    if (point && (latest === null || point.periodLabel > latest)) latest = point.periodLabel;
  }
  return latest;
}

/**
 * The CPI base year of the API's real values: the latest CPI year, the same for
 * every entity and period. The API states it only in an analytics unit
 * („RON (real 2025)", `resultAxis` on the server, the unit the map legend
 * shows), so this reads the smallest such series: the page's own entity and
 * year. An answer without a year means the API has no CPI base.
 */
const CPI_BASE_YEAR_QUERY = /* GraphQL */ `
  query GetBudgetCpiBaseYear($inputs: [AnalyticsInput!]!) {
    executionAnalytics(inputs: $inputs) {
      yAxis { unit }
    }
  }
`;

const CpiBaseYearResponseSchema = z.object({
  executionAnalytics: z.array(z.object({ yAxis: z.object({ unit: z.string() }) })),
});

/** The year in an API unit such as „RON/capita (real 2025)"; null without one. */
export function parseCpiBaseYear(unit: string | undefined): number | null {
  const year = unit?.match(/\(real (\d{4})\)/)?.[1];
  return year === undefined ? null : Number(year);
}

export async function fetchCpiBaseYear(
  params: { readonly cui: string; readonly year: number; readonly reportType: GqlReportType },
  signal?: AbortSignal,
): Promise<number | null> {
  const raw = await graphqlQuery<unknown>(
    CPI_BASE_YEAR_QUERY,
    {
      inputs: [{
        seriesId: "cpi-base-year",
        filter: {
          account_category: "ch",
          report_type: params.reportType,
          report_period: {
            type: "YEAR",
            selection: { interval: { start: String(params.year), end: String(params.year) } },
          },
          entity_cuis: [params.cui],
          normalization: "total",
          currency: "RON",
          inflation_adjusted: true,
        },
      }],
    },
    { operationName: "budget-cpi-base-year", auth: "none", signal },
  );
  return parseCpiBaseYear(CpiBaseYearResponseSchema.parse(raw).executionAnalytics[0]?.yAxis.unit);
}

/** How long a read with real values waits for the CPI base year before labelling without it („RON (real)"). */
export const CPI_BASE_YEAR_DEADLINE_MS = 1000;

/** The CPI base year, or null when the read fails or outlasts the deadline: it never holds the budget's figures. */
async function cpiBaseYearWithin(read: Promise<number | null>): Promise<number | null> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<null>((resolve) => { timer = setTimeout(() => resolve(null), CPI_BASE_YEAR_DEADLINE_MS); });
  try {
    return await Promise.race([read.catch(() => null), deadline]);
  } finally {
    clearTimeout(timer);
  }
}

/** The years of a period past the CPI base year: the API has no price index for them, so no real amounts. */
function yearsPastCpiBase(period: ReportPeriodInput, cpiBaseYear: number | null): number[] {
  if (cpiBaseYear === null) return [];
  const { yearFrom, yearTo } = periodYearBounds(period);
  const years: number[] = [];
  for (let year = Math.max(yearFrom, cpiBaseYear + 1); year <= yearTo; year += 1) years.push(year);
  return years;
}

type BudgetSeriesPoint = z.infer<typeof BudgetSeriesPointSchema>;
type BudgetSummaryPoint = z.infer<typeof BudgetSummaryPointSchema>;

function summaryPeriodLabel(
  point: BudgetSummaryPoint,
  frequency: ReportPeriodInput["type"],
): string {
  if (frequency === "YEAR") return String(point.year);
  if (frequency === "QUARTER") {
    return `${String(point.year)}-Q${String(point.quarter ?? 0)}`;
  }
  return `${String(point.year)}-${String(point.month ?? 0).padStart(2, "0")}`;
}

function groupSeriesPoints(
  points: readonly BudgetSeriesPoint[],
): BudgetSeriesPoint[] {
  const amounts = new Map<string, number>();
  for (const point of points) {
    amounts.set(
      point.periodLabel,
      (amounts.get(point.periodLabel) ?? 0) + point.amount,
    );
  }
  return [...amounts.entries()]
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([periodLabel, amount]) => ({ periodLabel, amount }));
}

function summaryMetricPoints(params: {
  readonly points: readonly BudgetSummaryPoint[];
  readonly frequency: ReportPeriodInput["type"];
  readonly metric: "totalIncome" | "totalExpense" | "budgetBalance";
  readonly mainCreditorCui?: string;
}): BudgetSeriesPoint[] {
  const filtered = params.mainCreditorCui
    ? params.points.filter(
        (point) => point.mainCreditorCui === params.mainCreditorCui,
      )
    : params.points;
  return groupSeriesPoints(
    filtered.map((point) => ({
      periodLabel: summaryPeriodLabel(point, params.frequency),
      amount: point[params.metric],
    })),
  );
}

function toBudgetReportType(
  reportType?: GqlReportType | string | null,
): BudgetReportType {
  switch (reportType) {
    case "DETAILED":
    case "EXECUTION_DETAILED":
    case "Executie bugetara detaliata":
      return "EXECUTION_DETAILED";
    case "SECONDARY_AGGREGATED":
    case "EXECUTION_AGG_SECONDARY":
    case "Executie bugetara agregata la nivel de ordonator secundar":
      return "EXECUTION_AGG_SECONDARY";
    case "PRINCIPAL_AGGREGATED":
    case "EXECUTION_AGG_PRINCIPAL":
    case "Executie bugetara agregata la nivel de ordonator principal":
      return "EXECUTION_AGG_PRINCIPAL";
    case undefined:
    case null:
      return "EXECUTION_DETAILED";
    default:
      throw new Error(
        `The redesign entity page does not support report type ${reportType}`,
      );
  }
}

function inferBudgetReportType(reportType?: string | null): BudgetReportType {
  try {
    return toBudgetReportType(reportType);
  } catch {
    return "EXECUTION_DETAILED";
  }
}

function toLegacyReportType(reportType: BudgetReportType): GqlReportType {
  switch (reportType) {
    case "EXECUTION_DETAILED":
      return "DETAILED";
    case "EXECUTION_AGG_SECONDARY":
      return "SECONDARY_AGGREGATED";
    case "EXECUTION_AGG_PRINCIPAL":
      return "PRINCIPAL_AGGREGATED";
  }
}

/**
 * The supported normalization for a request plus the caveats for what could
 * not be applied. One rule for fetching
 * and labelling: `resolveAppliedNormalization` in `@/lib/normalization`.
 */
export type { BudgetNormalizationCaveats } from "@/lib/normalization";

export function resolveBudgetNormalization(options: NormalizationOptions): {
  readonly normalization: BudgetNormalization;
  readonly caveats: BudgetNormalizationCaveats | null;
} {
  const applied = resolveAppliedNormalization(options);
  if (applied.normalization === "percent_gdp") {
    return { normalization: "PERCENT_GDP", caveats: applied.caveats };
  }
  if (applied.normalization === "per_capita") {
    return {
      normalization:
        applied.currency === "EUR" ? "PER_CAPITA_EURO" : "PER_CAPITA",
      caveats: applied.caveats,
    };
  }
  return {
    normalization: applied.currency === "EUR" ? "TOTAL_EURO" : "TOTAL",
    caveats: applied.caveats,
  };
}

/** The supported normalization for a request; never throws (see resolveBudgetNormalization). */
export function toBudgetNormalization(
  options: NormalizationOptions,
): BudgetNormalization {
  return resolveBudgetNormalization(options).normalization;
}

function periodValues(period: ReportPeriodInput): readonly string[] {
  if (period.selection.dates !== undefined) return period.selection.dates;
  return [period.selection.interval.start, period.selection.interval.end];
}

function periodYearBounds(period: ReportPeriodInput): {
  yearFrom: number;
  yearTo: number;
} {
  const years = periodValues(period).map((value) => Number(value.slice(0, 4)));
  if (years.some((year) => !Number.isInteger(year))) {
    throw new Error("Invalid report period year");
  }
  return { yearFrom: Math.min(...years), yearTo: Math.max(...years) };
}

function filterSeriesPeriod(
  points: readonly BudgetSeriesPoint[],
  period: ReportPeriodInput,
): BudgetSeriesPoint[] {
  if (period.selection.dates !== undefined) {
    const dates = new Set<string>(period.selection.dates);
    return points.filter((point) => dates.has(point.periodLabel));
  }

  const { start, end } = period.selection.interval;
  return points.filter(
    (point) => point.periodLabel >= start && point.periodLabel <= end,
  );
}

function latestAmount(
  points: readonly BudgetSeriesPoint[],
  period: ReportPeriodInput,
): number | null {
  const lastSelected =
    period.selection.dates !== undefined
      ? [...period.selection.dates].sort()[period.selection.dates.length - 1]
      : period.selection.interval.end;
  return (
    points.find((point) => point.periodLabel === lastSelected)?.amount ?? null
  );
}

function toGrowthPoints(
  points: readonly BudgetSeriesPoint[],
  period: ReportPeriodInput,
): BudgetSeriesPoint[] {
  const selectedDates: string[] | undefined =
    period.selection.dates === undefined
      ? undefined
      : [...new Set(period.selection.dates)].sort();
  const periodIndex = (label: string): number => {
    const year = Number(label.slice(0, 4));
    if (period.type === "YEAR") return year;
    return (
      year * (period.type === "MONTH" ? 12 : 4) +
      Number(label.slice(period.type === "MONTH" ? 5 : 6))
    );
  };
  const growth: BudgetSeriesPoint[] = [];
  for (let index = 1; index < points.length; index += 1) {
    const previous = points[index - 1];
    const current = points[index];
    if (
      previous === undefined ||
      current === undefined ||
      previous.amount === 0 ||
      (selectedDates !== undefined
        ? selectedDates.indexOf(current.periodLabel) !==
          selectedDates.indexOf(previous.periodLabel) + 1
        : periodIndex(current.periodLabel) !==
          periodIndex(previous.periodLabel) + 1)
    )
      continue;
    growth.push({
      periodLabel: current.periodLabel,
      amount:
        ((current.amount - previous.amount) / Math.abs(previous.amount)) * 100,
    });
  }
  return growth;
}

/** The series' unit as the API writes one (`resultAxis`: „RON/capita (real 2025)"); the page shows `getNormalizationUnit`'s. */
function seriesUnit(normalization: BudgetNormalization, options: NormalizationOptions, cpiBaseYear: number | null): string {
  const applied = resolveAppliedNormalization(options);
  if (normalization === "PERCENT_GDP") return "%";
  const capita = applied.normalization === "per_capita" ? "/capita" : "";
  const real = cpiBaseYear === null ? " (real)" : ` (real ${String(cpiBaseYear)})`;
  return `${applied.currency}${capita}${applied.inflationAdjusted ? real : ""}`;
}

function toAnalyticsSeries(params: {
  readonly id: string;
  readonly points: readonly BudgetSeriesPoint[];
  readonly period: ReportPeriodInput;
  readonly normalization: BudgetNormalization;
  readonly showPeriodGrowth: boolean;
  readonly options: NormalizationOptions;
  readonly cpiBaseYear: number | null;
  /** Years a real series leaves out entirely (no tick, no row): no price index for them yet. */
  readonly omittedYears: readonly number[];
}): AnalyticsSeries {
  const kept = (label: string) => !params.omittedYears.includes(Number(label.slice(0, 4)));
  const selected = filterSeriesPeriod(params.points, params.period);
  const points = (params.showPeriodGrowth
    ? toGrowthPoints(selected, params.period)
    : selected).filter((point) => kept(point.periodLabel));
  return {
    seriesId: params.id,
    xAxis: { name: "Period", type: "STRING", unit: params.period.type },
    yAxis: {
      name: params.showPeriodGrowth ? "Growth" : "Amount",
      type: "FLOAT",
      unit: params.showPeriodGrowth ? "%" : seriesUnit(params.normalization, params.options, params.cpiBaseYear),
    },
    data: points.map((point) => ({ x: point.periodLabel, y: point.amount })),
    missingPeriods: getPeriodLabels(params.period).filter(
      (label) => kept(label) && !points.some((point) => point.periodLabel === label),
    ),
  };
}

/** Any other code is `null`, the same as one the API rejects, so nothing of it is kept with the page. */
function institutionOnly(answer: z.infer<typeof EntityMetadataResponseSchema>): z.infer<typeof EntityMetadataResponseSchema> {
  return answer.entity !== null && isInstitution(answer.entity) ? answer : { entity: null };
}

export interface EntityDetailsRequestOptions {
  readonly signal?: AbortSignal;
  readonly readSource?: <T>(
    queryKey: readonly unknown[],
    load: (signal?: AbortSignal) => Promise<T>,
  ) => Promise<T>;
}

export async function fetchRedesignEntityDetails(
  params: {
    readonly cui: string;
    readonly reportPeriod: ReportPeriodInput;
    readonly reportType?: GqlReportType;
    readonly trendPeriod?: ReportPeriodInput;
    readonly mainCreditorCui?: string;
  } & NormalizationOptions,
  options: EntityDetailsRequestOptions = {},
): Promise<EntityDetailsData | null> {
  const readSource: NonNullable<EntityDetailsRequestOptions["readSource"]> =
    options.readSource ?? ((_queryKey, load) => load(options.signal));
  const populationYear = periodYearBounds(params.reportPeriod).yearTo;
  const { entity: metadata } = await readSource(
    ["entityBudgetMetadata", params.cui, populationYear],
    async (signal) => institutionOnly(EntityMetadataResponseSchema.parse(await graphqlQuery<unknown>(
      ENTITY_METADATA_QUERY,
      { cui: params.cui, populationYear },
      {
        operationName: "entity-metadata",
        auth: "none",
        signal,
      },
    ))),
  );
  if (metadata === null) return null;

  const reportType =
    params.reportType !== undefined
      ? toBudgetReportType(params.reportType)
      : inferBudgetReportType(
          metadata.budget?.reportType ?? metadata.reference?.defaultReportType,
        );
  const legacyReportType = toLegacyReportType(reportType);
  const territory = metadata.reference?.territory ?? metadata.territory;
  const mappedTerritory = mapEntityTerritory(territory);
  const annualPopulation = metadata.annualPopulation ?? null;
  const parents = metadata.reference?.parents;
  const standsAlone = parents && [parents.cui1, parents.cui2].every((cui) => !cui?.trim() || cui.trim() === metadata.cui);
  const base: EntityDetailsData = {
    cui: metadata.cui,
    name:
      metadata.reference?.name ?? metadata.organization?.name ?? metadata.cui,
    address: metadata.reference?.address ?? null,
    default_report_type: legacyReportType,
    // The entity's own report (the metadata never depends on the page's request): an aggregate means it funds others.
    entity_report_type: toLegacyReportType(
      inferBudgetReportType(metadata.budget?.reportType ?? metadata.reference?.defaultReportType),
    ),
    entity_type: metadata.reference?.entityType ?? null,
    ...(metadata.reference === null ? { unlisted: true as const } : {}),
    ...(standsAlone ? { stands_alone: true as const } : {}),
    ...(metadata.courtCostsCounterpart ? { courtCostsCounterpart: metadata.courtCostsCounterpart } : {}),
    is_uat: metadata.reference?.isUat ?? false,
    is_territorial_executive: metadata.reference?.isTerritorialExecutive,
    annualPopulation,
    latestCompleteYear: metadata.budget?.latestCompleteYear ?? null,
    cpiBaseYear: null,
    notInflationAdjustedYear: null,
    yearsWithoutPriceIndex: [],
    uat: mappedTerritory === null ? null : {
      ...mappedTerritory,
      population: annualPopulation?.population ?? null,
    },
    totalIncome: null,
    totalExpenses: null,
    budgetBalance: null,
    incomeTrend: null,
    expenseTrend: null,
    balanceTrend: null,
  };

  if (metadata.budget?.presence !== true) {
    return {
      ...base,
      normalizationCaveats: resolveBudgetNormalization(params).caveats,
    };
  }

  const trendPeriod = params.trendPeriod ?? params.reportPeriod;
  const currentBounds = periodYearBounds(params.reportPeriod);
  const trendBounds = periodYearBounds(trendPeriod);
  const summaryYearFrom = Math.min(
    currentBounds.yearFrom,
    trendBounds.yearFrom,
  );
  const summaryYearTo = Math.max(currentBounds.yearTo, trendBounds.yearTo);
  const { normalization, caveats: normalizationCaveats } =
    resolveBudgetNormalization(params);
  base.normalizationCaveats = normalizationCaveats;
  const applied = resolveAppliedNormalization(params);
  /** The income, expense and balance points, real or nominal (the same read the nominal page makes). */
  const readBudgetPoints = async (inflationAdjusted: boolean) => {
    const normalized = normalization !== "TOTAL" || applied.currency !== "RON" || inflationAdjusted;
    const budgetVariables = {
      cui: params.cui,
      reportType,
      frequency: params.reportPeriod.type,
      summaryYearFrom,
      summaryYearTo,
      normalization,
      normalized,
      currency: applied.currency,
      inflationAdjusted,
      ...(normalized && params.mainCreditorCui !== undefined
        ? { mainCreditorCui: params.mainCreditorCui }
        : {}),
    };
    const budget = await readSource(
      ["entityBudgetSeries", budgetVariables],
      async (signal) => {
        const raw = await graphqlQuery<unknown>(ENTITY_BUDGET_QUERY, budgetVariables, {
          operationName: "entity-budget",
          auth: "none",
          signal,
        });
        return normalized
          ? { kind: "normalized" as const, ...EntityBudgetSeriesResponseSchema.parse(raw) }
          : { kind: "nominal" as const, ...EntityBudgetSummaryResponseSchema.parse(raw) };
      },
    );
    const choosePoints = (
      metric: "totalIncome" | "totalExpense" | "budgetBalance",
    ): BudgetSeriesPoint[] =>
      budget.kind === "nominal"
        ? summaryMetricPoints({
            points: budget.summary,
            frequency: params.reportPeriod.type,
            metric,
            ...(params.mainCreditorCui !== undefined
              ? { mainCreditorCui: params.mainCreditorCui }
              : {}),
          })
        : groupSeriesPoints(budget[metric]);
    return {
      income: choosePoints("totalIncome"),
      expense: choosePoints("totalExpense"),
      balance: choosePoints("budgetBalance"),
    };
  };
  const budgetRead = readBudgetPoints(applied.inflationAdjusted);
  // Real values only: the CPI base year their unit names, read beside the budget. One answer serves every
  // entity; a failed or slow read (`CPI_BASE_YEAR_DEADLINE_MS`) only drops the year from the label.
  const cpiBaseYearRead = applied.inflationAdjusted
    ? cpiBaseYearWithin(readSource(
        ["budgetCpiBaseYear"],
        (signal) => fetchCpiBaseYear({ cui: params.cui, year: currentBounds.yearTo, reportType: legacyReportType }, signal),
      ))
    : Promise.resolve(null);
  const { income, expense, balance } = await budgetRead;
  const cpiBaseYear = await cpiBaseYearRead;
  base.cpiBaseYear = cpiBaseYear;
  // Past the CPI base year the API has no price index (and refuses to guess): the selected year shows its
  // nominal amounts, labelled as such (`notInflationAdjustedYear`); the real trends leave those years out.
  const omittedYears = yearsPastCpiBase(trendPeriod, cpiBaseYear);
  base.yearsWithoutPriceIndex = omittedYears;
  const selectedPastBase = yearsPastCpiBase(params.reportPeriod, cpiBaseYear).includes(currentBounds.yearTo);
  const shown = selectedPastBase ? await readBudgetPoints(false) : { income, expense, balance };
  if (selectedPastBase) base.notInflationAdjustedYear = currentBounds.yearTo;
  const totals = {
    totalIncome: latestAmount(shown.income, params.reportPeriod),
    totalExpenses: latestAmount(shown.expense, params.reportPeriod),
    budgetBalance: latestAmount(shown.balance, params.reportPeriod),
  };

  return {
    ...base,
    ...totals,
    incomeTrend: toAnalyticsSeries({
      id: "income",
      points: income,
      period: trendPeriod,
      normalization,
      showPeriodGrowth: params.show_period_growth === true,
      options: params,
      cpiBaseYear,
      omittedYears,
    }),
    expenseTrend: toAnalyticsSeries({
      id: "expense",
      points: expense,
      period: trendPeriod,
      normalization,
      showPeriodGrowth: params.show_period_growth === true,
      options: params,
      cpiBaseYear,
      omittedYears,
    }),
    balanceTrend: toAnalyticsSeries({
      id: "balance",
      points: balance,
      period: trendPeriod,
      normalization,
      showPeriodGrowth: params.show_period_growth === true,
      options: params,
      cpiBaseYear,
      omittedYears,
    }),
  };
}

const EntityRelationshipsResponseSchema = z.object({
  referencePublicEntity: z
    .object({
      parents: z.object({
        cui1: z.string().nullable(),
        cui2: z.string().nullable(),
      }),
    })
    .nullable(),
  referencePublicEntityChildren: z.array(
    z.object({ cui: z.string(), name: z.string() }),
  ),
});

const OrganizationLabelsResponseSchema = z.object({
  organizationLabels: z.array(
    z.object({
      cui: z.string().nullable(),
      canonicalName: z.string().nullable(),
      status: z.enum(["named", "placeholder", "unavailable"]),
    }),
  ),
});

const ENTITY_RELATIONSHIPS_QUERY = /* GraphQL */ `
  query GetEntityRelationships($cui: CUI!) {
    referencePublicEntity(cui: $cui) {
      parents {
        cui1
        cui2
      }
    }
    referencePublicEntityChildren(cui: $cui) {
      cui
      name
    }
  }
`;

const ORGANIZATION_LABELS_QUERY = /* GraphQL */ `
  query GetOrganizationLabels($cuis: [String!]!) {
    organizationLabels(cuis: $cuis) {
      cui
      canonicalName
      status
    }
  }
`;

export async function fetchRedesignEntityRelationships(
  cui: string,
): Promise<Pick<EntityDetailsData, "children" | "parents">> {
  const raw = await graphqlQuery<unknown>(
    ENTITY_RELATIONSHIPS_QUERY,
    { cui },
    {
      operationName: "entity-relationships",
      auth: "none",
    },
  );
  const response = EntityRelationshipsResponseSchema.parse(raw);
  const parentCuis = [
    response.referencePublicEntity?.parents.cui1,
    response.referencePublicEntity?.parents.cui2,
  ].filter((value): value is string => value !== null && value !== undefined);

  let parents: Array<{ cui: string; name: string }> = [];
  if (parentCuis.length > 0) {
    const labelsRaw = await graphqlQuery<unknown>(
      ORGANIZATION_LABELS_QUERY,
      { cuis: parentCuis },
      {
        operationName: "entity-parent-labels",
        auth: "none",
      },
    );
    const labels =
      OrganizationLabelsResponseSchema.parse(labelsRaw).organizationLabels;
    parents = parentCuis.map((parentCui, index) => ({
      cui: parentCui,
      name: labels[index]?.canonicalName ?? parentCui,
    }));
  }

  return { children: response.referencePublicEntityChildren, parents };
}

const EntityRoutingResponseSchema = z.object({
  referencePublicEntity: z
    .object({
      cui: z.string(),
      entityType: z.string().nullable(),
      isUat: z.boolean(),
      isTerritorialExecutive: z.boolean(),
    })
    .nullable(),
});

const ENTITY_ROUTING_QUERY = /* GraphQL */ `
  query GetEntityRoutingSummary($cui: CUI!) {
    referencePublicEntity(cui: $cui) {
      cui
      entityType
      isUat
      isTerritorialExecutive
    }
  }
`;

export async function fetchRedesignEntityRoutingSummary(
  cui: string,
): Promise<EntityRoutingSummary | null> {
  const raw = await graphqlQuery<unknown>(
    ENTITY_ROUTING_QUERY,
    { cui },
    {
      operationName: "entity-routing-summary",
      auth: "none",
    },
  );
  const entity = EntityRoutingResponseSchema.parse(raw).referencePublicEntity;
  if (entity === null) return null;
  return {
    cui: entity.cui,
    entity_type: entity.entityType,
    is_uat: entity.isUat,
    is_territorial_executive: entity.isTerritorialExecutive,
  };
}

const BudgetReportSchema = z.object({
  reportId: z.string(),
  entityCui: z.string(),
  entityName: z.string().nullable(),
  reportType: z.string(),
  mainCreditorCui: z.string().nullable(),
  reportDate: z.string().nullable(),
  reportingYear: z.number().int(),
  budgetSectorId: z.number().int().nullable(),
  downloadLinks: z.array(z.string()),
});

const BudgetReportsResponseSchema = z.object({
  budgetReports: z.object({
    items: z.array(BudgetReportSchema),
    total: z.number().int().nullable(),
    estimated: z.boolean(),
    caveats: z.array(z.string()),
  }),
});

const BUDGET_REPORTS_QUERY = /* GraphQL */ `
  query GetEntityReports(
    $filter: BudgetReportFilter!
    $page: Int!
    $pageSize: Int!
  ) {
    budgetReports(filter: $filter, page: $page, pageSize: $pageSize) {
      items {
        reportId
        entityCui
        entityName
        reportType
        mainCreditorCui
        reportDate
        reportingYear
        budgetSectorId
        downloadLinks
      }
      total
      estimated
      caveats
    }
  }
`;

function toBudgetReportFilter(
  filter: ReportsFilterInput,
): Record<string, unknown> {
  if (filter.search !== undefined) {
    throw new Error(
      "Report search is not available in the redesign reports adapter yet",
    );
  }

  const reportDateFrom = filter.report_date_start ?? filter.report_date_end;
  const reportDateTo = filter.report_date_end ?? filter.report_date_start;

  const reportTypeValue = (reportType: GqlReportType): string => {
    switch (reportType) {
      case "COMMITMENT_PRINCIPAL_AGGREGATED":
        return "Executie - Angajamente bugetare agregat principal";
      case "COMMITMENT_SECONDARY_AGGREGATED":
        return "Executie - Angajamente bugetare agregat secundar";
      case "COMMITMENT_DETAILED":
        return "Executie - Angajamente bugetare detaliat";
      default:
        return toReportTypeValue(reportType);
    }
  };

  return {
    ...(filter.entity_cui ? { entityCui: { eq: filter.entity_cui } } : {}),
    ...(filter.reporting_year
      ? { reportingYear: { eq: filter.reporting_year } }
      : {}),
    ...(filter.reporting_period
      ? { reportingPeriod: { eq: filter.reporting_period } }
      : {}),
    ...(filter.report_type
      ? { reportType: { eq: reportTypeValue(filter.report_type) } }
      : {}),
    ...(reportDateFrom && reportDateTo
      ? { reportDate: { between: { from: reportDateFrom, to: reportDateTo } } }
      : {}),
    ...(filter.main_creditor_cui
      ? { mainCreditorCui: { eq: filter.main_creditor_cui } }
      : {}),
  };
}

function toReportNode(report: z.infer<typeof BudgetReportSchema>): ReportNode {
  const sectorId =
    report.budgetSectorId === null ? "" : String(report.budgetSectorId);
  const mainCreditorCui = report.mainCreditorCui ?? report.entityCui;
  return {
    report_id: report.reportId,
    reporting_year: report.reportingYear,
    report_type: report.reportType,
    report_date: report.reportDate ?? "",
    download_links: report.downloadLinks,
    main_creditor: {
      cui: mainCreditorCui,
      name: mainCreditorCui,
    },
    budgetSector: { sector_id: sectorId, sector_description: sectorId },
  };
}

export async function fetchRedesignReportsConnection(
  filter: ReportsFilterInput,
  limit = 10,
  offset = 0,
): Promise<ReportConnection> {
  if (limit < 1) throw new Error("Report page size must be positive");
  const page = Math.floor(offset / limit) + 1;
  const raw = await graphqlQuery<unknown>(
    BUDGET_REPORTS_QUERY,
    {
      filter: toBudgetReportFilter(filter),
      page,
      pageSize: limit,
    },
    {
      operationName: "entity-reports",
      auth: "none",
    },
  );
  const response = BudgetReportsResponseSchema.parse(raw).budgetReports;
  const totalCount = response.total ?? response.items.length;
  return {
    nodes: response.items.map(toReportNode),
    pageInfo: {
      totalCount,
      hasNextPage: page * limit < totalCount,
      hasPreviousPage: page > 1,
    },
  };
}

const BudgetLineItemSchema = z.object({
  normalizedAmounts: z
    .object({
      ytdAmount: MoneySchema,
      monthlyAmount: MoneySchema,
      quarterlyAmount: MoneySchema.nullable(),
    })
    .nullish(),
  executionLineItemId: z.string(),
  accountCategory: z.enum(["INCOME", "EXPENSE"]),
  fundingSource: z.string().nullable(),
  fundingSourceId: z.number().int(),
  expenseType: z.string().nullable(),
  anomaly: z.string().nullable(),
  functionalCode: z.string(),
  functionalName: z.string().nullable(),
  economicCode: z.string().nullable(),
  economicName: z.string().nullable(),
  ytdAmount: MoneySchema,
  quarterlyAmount: MoneySchema.nullable(),
  monthlyAmount: MoneySchema,
});

const BudgetLineItemsResponseSchema = z.object({
  budgetExecutionLineItems: z.object({
    edges: z.array(z.object({ node: BudgetLineItemSchema })),
    pageInfo: z.object({
      hasNextPage: z.boolean(),
      endCursor: z.string().nullable(),
    }),
  }),
});

const BUDGET_LINE_ITEMS_QUERY = /* GraphQL */ `
  query GetEntityLineItems(
    $currency: BudgetCurrency!
    $inflationAdjusted: Boolean!
    $normalization: BudgetNormalization!
    $filter: BudgetFactFilter!
    $first: Int!
    $after: String
  ) {
    budgetExecutionLineItems(
      currency: $currency
      inflationAdjusted: $inflationAdjusted
      normalization: $normalization
      filter: $filter
      sort: AMOUNT_DESC
      first: $first
      after: $after
    ) {
      edges {
        node {
          executionLineItemId
          accountCategory
          fundingSource
          fundingSourceId
          expenseType
          anomaly
          functionalCode
          functionalName
          economicCode
          economicName
          ytdAmount
          quarterlyAmount
          monthlyAmount
          normalizedAmounts {
            ytdAmount
            monthlyAmount
            quarterlyAmount
          }
        }
      }
      pageInfo {
        hasNextPage
        endCursor
      }
    }
  }
`;

const LINE_ITEM_PAGE_SIZE = 100;
const MAX_LINE_ITEMS_PER_CATEGORY = 15_000;

function latestPeriodValue(period: ReportPeriodInput): string {
  const values = [...periodValues(period)].sort();
  return values[values.length - 1] ?? "";
}

function toLineItemFilter(params: {
  readonly cui: string;
  readonly reportPeriod: ReportPeriodInput;
  readonly reportType: BudgetReportType;
  readonly accountCategory: "INCOME" | "EXPENSE";
  readonly mainCreditorCui?: string;
}): Record<string, unknown> {
  const periodValue = latestPeriodValue(params.reportPeriod);
  const year = Number(periodValue.slice(0, 4));
  if (!Number.isInteger(year))
    throw new Error("Invalid line-item reporting year");

  return {
    reportingYear: { eq: year },
    reportType: { eq: params.reportType },
    accountCategory: { eq: params.accountCategory },
    frequency: { eq: params.reportPeriod.type },
    entityCuis: { in: [params.cui] },
    ...(params.reportPeriod.type === "MONTH"
      ? { months: { in: [Number(periodValue.slice(5, 7))] } }
      : {}),
    ...(params.reportPeriod.type === "QUARTER"
      ? { quarters: { in: [Number(periodValue.slice(-1))] } }
      : {}),
    ...(params.mainCreditorCui
      ? { mainCreditorCui: { eq: params.mainCreditorCui } }
      : {}),
  };
}

async function fetchLineItemCategory(params: {
  readonly currency: "RON" | "EUR" | "USD";
  readonly inflationAdjusted: boolean;
  readonly normalization: BudgetNormalization;
  readonly cui: string;
  readonly reportPeriod: ReportPeriodInput;
  readonly reportType: BudgetReportType;
  readonly accountCategory: "INCOME" | "EXPENSE";
  readonly mainCreditorCui?: string;
  readonly signal?: AbortSignal;
}): Promise<Array<z.infer<typeof BudgetLineItemSchema>> | null> {
  const filter = toLineItemFilter(params);
  const items: Array<z.infer<typeof BudgetLineItemSchema>> = [];
  let after: string | null = null;

  while (items.length < MAX_LINE_ITEMS_PER_CATEGORY) {
    params.signal?.throwIfAborted();
    const raw: unknown = await graphqlQuery<unknown>(
      BUDGET_LINE_ITEMS_QUERY,
      {
        filter,
        normalization: params.normalization,
        currency: params.currency,
        inflationAdjusted: params.inflationAdjusted,
        first: LINE_ITEM_PAGE_SIZE,
        after,
      },
      {
        operationName: `entity-line-items-${params.accountCategory.toLowerCase()}`,
        auth: "none",
        signal: params.signal,
      },
    );
    params.signal?.throwIfAborted();
    const parsed: z.infer<typeof BudgetLineItemsResponseSchema> =
      BudgetLineItemsResponseSchema.parse(raw);
    const page: z.infer<
      typeof BudgetLineItemsResponseSchema
    >["budgetExecutionLineItems"] = parsed.budgetExecutionLineItems;
    for (const { node } of page.edges) {
      if (params.normalization === "TOTAL" && params.currency === "RON" && !params.inflationAdjusted) items.push(node);
      else {
        // All rows share one entity/year. A gap invalidates this requested dataset.
        if (node.normalizedAmounts == null) return null;
        items.push({ ...node, ...node.normalizedAmounts });
      }
    }
    if (!page.pageInfo.hasNextPage) return items;
    if (page.pageInfo.endCursor === null) {
      throw new Error(
        "The redesign line-item API returned hasNextPage without an end cursor",
      );
    }
    after = page.pageInfo.endCursor;
  }

  throw new Error(
    `The redesign line-item result exceeded ${MAX_LINE_ITEMS_PER_CATEGORY} items`,
  );
}

const SPENDING_BY_CHAPTER_QUERY = /* GraphQL */ `
  query GetEntitySpendingByChapter($filter: BudgetFactFilter!, $cui: CUI!, $reportType: BudgetReportType!, $year: Int!, $withMonths: Boolean!) {
    budgetAggregateByClassification(filter: $filter, complete: true) {
      functionalCode
      amount
    }
    months: budgetEntitySummary(cui: $cui, reportType: $reportType, frequency: MONTH, yearFrom: $year, yearTo: $year) @include(if: $withMonths) {
      reportType
      mainCreditorCui
      month
    }
  }
`;

const REPORTED_MONTHS_QUERY = /* GraphQL */ `
  query GetEntityReportedMonths($cui: CUI!, $year: Int!) {
    months: budgetEntitySummary(cui: $cui, frequency: MONTH, yearFrom: $year, yearTo: $year) {
      reportType
      mainCreditorCui
      month
    }
  }
`;

const ReportedMonthsSchema = z.array(z.object({ reportType: BudgetReportTypeSchema, mainCreditorCui: z.string().nullable(), month: z.number().int().min(1).max(12) }));
const SpendingByChapterResponseSchema = z.object({
  budgetAggregateByClassification: z.array(z.object({ functionalCode: z.string(), amount: MoneySchema })),
  months: ReportedMonthsSchema.optional(),
});

export type ReportedMonth = { readonly reportType: GqlReportType; readonly mainCreditorCui: string | null; readonly month: number };
const toReportedMonths = (rows: z.infer<typeof ReportedMonthsSchema>): readonly ReportedMonth[] =>
  rows.map((row) => ({ ...row, reportType: toLegacyReportType(row.reportType) }));

/** The months of a year an institution has reported, for every report type at once: which one its page shows is known only from another read. */
export async function fetchReportedMonths(params: { readonly cui: string; readonly year: number }, signal?: AbortSignal): Promise<readonly ReportedMonth[]> {
  const raw = await graphqlQuery<unknown>(REPORTED_MONTHS_QUERY, params, { operationName: "entity-reported-months", auth: "none", signal });
  return toReportedMonths(z.object({ months: ReportedMonthsSchema }).parse(raw).months);
}

/**
 * An institution's spending in one period by functional chapter, in lei and largest first: the groups the page makes
 * of its budget lines, added up by the API in one answer instead of read line by line. What has no chapter is under `null`,
 * so that the amounts add up to the period's total. `withMonths`: in the same answer, the months of the period's year that were reported.
 */
export async function fetchSpendingByChapter(
  params: { readonly cui: string; readonly reportPeriod: ReportPeriodInput; readonly reportType: GqlReportType; readonly mainCreditorCui?: string; readonly withMonths?: boolean },
  signal?: AbortSignal,
): Promise<{ readonly chapters: readonly { readonly chapter: string | null; readonly amount: number }[]; readonly months: readonly ReportedMonth[] }> {
  const { cui, reportPeriod, mainCreditorCui, withMonths = false } = params;
  const reportType = toBudgetReportType(params.reportType);
  const filter = toLineItemFilter({ cui, reportPeriod, reportType, accountCategory: "EXPENSE", ...(mainCreditorCui ? { mainCreditorCui } : {}) });
  const variables = { filter, cui, reportType, year: Number(latestPeriodValue(reportPeriod).slice(0, 4)), withMonths };
  const raw = await graphqlQuery<unknown>(SPENDING_BY_CHAPTER_QUERY, variables, { operationName: "entity-spending-by-chapter", auth: "none", signal });
  const amounts = new Map<string | null, number>();
  const answer = SpendingByChapterResponseSchema.parse(raw);
  for (const { functionalCode, amount } of answer.budgetAggregateByClassification) {
    const chapter = functionalChapterOf(functionalCode);
    amounts.set(chapter, (amounts.get(chapter) ?? 0) + amount);
  }
  const chapters = [...amounts].map(([chapter, amount]) => ({ chapter, amount })).sort((a, b) => b.amount - a.amount);
  return { chapters, months: toReportedMonths(answer.months ?? []) };
}

function toExecutionLineItem(
  item: z.infer<typeof BudgetLineItemSchema>,
  periodType: ReportPeriodInput["type"],
): ExecutionLineItem {
  const anomaly =
    item.anomaly === "YTD_ANOMALY" || item.anomaly === "MISSING_LINE_ITEM"
      ? item.anomaly
      : undefined;
  const expenseType =
    item.expenseType === "dezvoltare" || item.expenseType === "functionare"
      ? item.expenseType
      : undefined;
  const ytdAmount = item.ytdAmount;
  const quarterlyAmount = item.quarterlyAmount ?? 0;
  const monthlyAmount = item.monthlyAmount;
  const amount =
    periodType === "YEAR"
      ? ytdAmount
      : periodType === "QUARTER"
        ? quarterlyAmount
        : monthlyAmount;

  return {
    line_item_id: item.executionLineItemId,
    account_category: item.accountCategory === "EXPENSE" ? "ch" : "vn",
    funding_source_id: item.fundingSourceId,
    ...(expenseType ? { expense_type: expenseType } : {}),
    ...(anomaly ? { anomaly } : {}),
    functionalClassification: {
      functional_code: item.functionalCode,
      functional_name: item.functionalName ?? item.functionalCode,
    },
    economicClassification:
      item.economicCode === null
        ? null
        : {
            economic_code: item.economicCode,
            economic_name: item.economicName ?? item.economicCode,
          },
    ytd_amount: ytdAmount,
    quarterly_amount: quarterlyAmount,
    monthly_amount: monthlyAmount,
    amount,
  };
}

export async function fetchRedesignEntityExecutionLineItems(
  params: {
    readonly cui: string;
    readonly reportPeriod: ReportPeriodInput;
    readonly reportType?: GqlReportType;
    readonly mainCreditorCui?: string;
  } & NormalizationOptions,
  options: { readonly signal?: AbortSignal } = {},
): Promise<{
  nodes: ExecutionLineItem[];
  fundingSources: FundingSourceOption[];
}> {
  const normalization = toBudgetNormalization(params);
  const applied = resolveAppliedNormalization(params);
  const reportType = toBudgetReportType(params.reportType);
  const [expenses, income] = await Promise.all([
    fetchLineItemCategory({
      normalization,
      currency: applied.currency,
      inflationAdjusted: applied.inflationAdjusted,
      cui: params.cui,
      reportPeriod: params.reportPeriod,
      reportType,
      accountCategory: "EXPENSE",
      signal: options.signal,
      ...(params.mainCreditorCui
        ? { mainCreditorCui: params.mainCreditorCui }
        : {}),
    }),
    fetchLineItemCategory({
      normalization,
      currency: applied.currency,
      inflationAdjusted: applied.inflationAdjusted,
      cui: params.cui,
      reportPeriod: params.reportPeriod,
      reportType,
      accountCategory: "INCOME",
      signal: options.signal,
      ...(params.mainCreditorCui
        ? { mainCreditorCui: params.mainCreditorCui }
        : {}),
    }),
  ]);
  // Unsupported normalization (or a year with no real amounts) is an empty requested dataset, not a page error.
  // The page asks for a year with no price index yet in nominal terms (`EntityDetailsData.notInflationAdjustedYear`).
  if (expenses === null || income === null)
    return { nodes: [], fundingSources: [] };
  const rawItems = [...expenses, ...income];
  const fundingSourceMap = new Map<number, string>();
  for (const item of rawItems) {
    fundingSourceMap.set(
      item.fundingSourceId,
      item.fundingSource ?? String(item.fundingSourceId),
    );
  }
  const fundingSources = [...fundingSourceMap.entries()].map(
    ([sourceId, description]) => ({
      source_id: String(sourceId),
      source_description: description,
    }),
  );

  return {
    nodes: rawItems.map((item) =>
      toExecutionLineItem(item, params.reportPeriod.type),
    ),
    fundingSources,
  };
}
