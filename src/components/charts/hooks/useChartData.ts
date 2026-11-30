import { hashKey, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo } from "react";
import { t } from "@lingui/core/macro";

import { getChartAnalytics, getStaticChartAnalytics } from "@/lib/api/charts";
import { fetchCommitmentsAnalytics, type CommitmentsAnalyticsInput } from "@/lib/api/commitments";
import {
    AnalyticsFilterType,
    AnalyticsInput,
    Chart,
    AnalyticsSeries,
    Series,
    defaultYearRange,
    SeriesConfig,
    CommitmentsSeriesConfiguration,
    CompaniesAnalyticsSeriesConfiguration,
    InsSeriesConfiguration,
    StaticSeriesConfiguration,
} from "@/schemas/charts";
import { normalizeAnalyticsFilter, prepareCommitmentsFilterForServer } from "@/lib/filterUtils";
import { generateHash, convertDaysToMs, getUserLocale } from "@/lib/utils";
import { calculateAllSeriesData, getCompleteOperandSeriesIds } from "@/lib/chart-calculation-utils";
import { companiesSeriesRefusedBy, companiesSeriesWithdrawn, mapCompaniesSeriesToAnalyticsSeries } from "@/lib/companies-chart-series";
import { COMPANIES_CHART_QUERY_KEY, knownRefusedReleases, rememberRefusedRelease, useRefusedReleases } from "@/features/private-companies/lib/company-release-refusals";
import { companiesAggregateProblem, companiesChartProblems, getCompaniesDependentSeriesIds } from "@/lib/companies-chart-guards";
import {
    validateAnalyticsSeries,
    sanitizeAnalyticsSeries,
    combineValidationResults,
    type ValidationResult,
    type DataValidationError,
} from "@/lib/chart-data-validation";
import { getXAxisUnit, parseMonth, parseQuarter } from "@/lib/chart-data-utils";
import { insSeriesRuntimeMapper } from "@/lib/ins-chart-series-utils";

interface UseChartDataProps {
    chart?: Chart;
    enabled?: boolean;
}

export type SeriesId = string;
export type Unit = string;

export type DataPointPayload = {
    id: SeriesId;
    series: Pick<Series, "id" | "label"> & { config: Pick<SeriesConfig, "color"> };
    year: number | string;
    originalLabel?: string | number;
    value: number;
    unit: string;
    initialValue: number;
    initialUnit: string;
    /** The source's exact decimal for the point, where it serves one (companies): `value` is only its plotting coordinate. */
    exact?: string;
    /** The point's coverage in words (who reported it). */
    note?: string;
};

export type TimeSeriesDataPoint = Record<SeriesId, DataPointPayload> & {
    year: number | string;
};

export type DataSeriesMap = Map<SeriesId, AnalyticsSeries>;
export type UnitMap = Map<SeriesId, Unit>;

export function useChartData({ chart, enabled = true }: UseChartDataProps) {
    const locale = getUserLocale();

    const analyticsInputs = useMemo(() => {
        if (!chart) return [];

        return chart.series
            .filter((series) => series.type === "line-items-aggregated-yearly")
            .map((series) => {
                const filter = series.filter as AnalyticsFilterType;
                const account_category = (filter.account_category ?? "ch") as "ch" | "vn";
                const normalizedFilter = normalizeAnalyticsFilter(
                    { ...filter, account_category } as AnalyticsFilterType
                );
                return {
                    seriesId: series.id,
                    filter: normalizedFilter,
                };
            });
    }, [chart]);

    const staticSeries = useMemo(() => {
        if (!chart) return [];
        return chart.series
            .filter((series) => series.type === "static-series")
            .map((series) => series as StaticSeriesConfiguration);
    }, [chart]);

    const insSeries = useMemo(() => {
        if (!chart) return [];
        return chart.series
            .filter((series) => series.type === "ins-series")
            .map((series) => series as InsSeriesConfiguration);
    }, [chart]);

    const companiesSeries = useMemo(() => {
        if (!chart) return [];
        return chart.series
            .filter((series) => series.type === "companies-analytics")
            .map((series) => series as CompaniesAnalyticsSeriesConfiguration);
    }, [chart]);

    const commitmentsSeriesInputs = useMemo<CommitmentsAnalyticsInput[]>(() => {
        if (!chart) return [];

        return chart.series
            .filter((series) => series.type === "commitments-analytics")
            .map((series) => {
                const commitmentsSeries = series as CommitmentsSeriesConfiguration;
                return {
                    seriesId: commitmentsSeries.id,
                    metric: commitmentsSeries.metric,
                    filter: prepareCommitmentsFilterForServer(commitmentsSeries.filter),
                } as CommitmentsAnalyticsInput;
            });
    }, [chart]);

    const analyticsInputsHash = useMemo(
        () => getAnalyticsInputHash(analyticsInputs),
        [analyticsInputs]
    );
    const staticSeriesIds = useMemo(
        () =>
            [
                ...new Set(
                    staticSeries.map((s) => s.seriesId).filter((id): id is string => !!id)
                ),
            ],
        [staticSeries]
    );
    const staticSeriesIdsHash = useMemo(
        () => getStaticSeriesInputHash(staticSeriesIds),
        [staticSeriesIds]
    );
    const insSeriesHash = useMemo(() => getInsSeriesInputHash(insSeries), [insSeries]);
    const companiesSeriesHash = useMemo(() => getCompaniesSeriesInputHash(companiesSeries), [companiesSeries]);
    const commitmentsSeriesInputsHash = useMemo(
        () => getCommitmentsSeriesInputHash(commitmentsSeriesInputs),
        [commitmentsSeriesInputs]
    );

    const hasChart = !!chart;
    const hasFilters = analyticsInputs.length > 0;
    const hasStaticSeries = staticSeries.length > 0;
    const hasInsSeries = insSeries.length > 0;
    const hasCompaniesSeries = companiesSeries.length > 0;
    const hasCommitmentsSeries = commitmentsSeriesInputs.length > 0;

    // Fetch dynamic series
    const {
        data: serverChartData,
        isLoading: isLoadingData,
        error: dataError,
    } = useQuery({
        queryKey: ["native-chart-data-v2", analyticsInputsHash],
        queryFn: ({ signal }) => getChartAnalytics(analyticsInputs, signal),
        enabled: enabled && hasChart && hasFilters,
        staleTime: convertDaysToMs(1),
        gcTime: convertDaysToMs(3),
    });

    // Fetch static series
    const {
        data: staticServerChartData,
        isLoading: isLoadingStaticData,
        error: staticDataError,
    } = useQuery({
        queryKey: ["chart-data", staticSeriesIdsHash, locale],
        queryFn: () => getStaticChartAnalytics(staticSeriesIds, locale),
        enabled: enabled && hasChart && hasStaticSeries,
        staleTime: convertDaysToMs(1),
        gcTime: convertDaysToMs(3),
    });

    // Fetch INS series and map observations to chart runtime series shape
    const {
        data: insSeriesResults,
        isLoading: isLoadingInsData,
        error: insDataError,
        refetch: retryInsData,
        isFetching: isRetryingInsData,
    } = useQuery({
        queryKey: ["chart-data-ins-native-v1", insSeriesHash, locale],
        queryFn: async ({ signal }) => {
            const results = await Promise.all(
                insSeries.map((series) => insSeriesRuntimeMapper.mapSeries({ series, signal }))
            );
            return results;
        },
        enabled: enabled && hasChart && hasInsSeries,
        staleTime: (query) => query.state.data?.some(result => result.retryable) ? 0 : convertDaysToMs(1),
        gcTime: convertDaysToMs(3),
    });

    // Company figures, each series on its pinned release: gaps as missing periods, exact values beside the plotted ones.
    // A release this browser has seen refused (by any reader) is neither read nor drawn; a refusal seen here is
    // remembered for every reader, and drops every other cached company chart (`company-release-refusals.ts`).
    const queryClient = useQueryClient();
    const refusedReleases = useRefusedReleases();
    const {
        data: companiesSeriesResults,
        isLoading: isLoadingCompaniesData,
        error: companiesDataError,
        refetch: retryCompaniesData,
        isFetching: isRetryingCompaniesData,
    } = useQuery({
        queryKey: [COMPANIES_CHART_QUERY_KEY, companiesSeriesHash, locale],
        queryFn: async ({ signal, queryKey }) => {
            const results = await Promise.all(companiesSeries.map(async (series) => {
                const refused = knownRefusedReleases(queryClient);
                const pin = series.release?.id ?? null;
                if (pin !== null && refused.has(pin)) return companiesSeriesWithdrawn(series, pin);
                const result = await mapCompaniesSeriesToAnalyticsSeries(series, signal, refused);
                // Known to every reader as soon as this read is refused, not once the chart's other series land.
                if (result.refusedRelease) rememberRefusedRelease(queryClient, result.refusedRelease, { keepChartQuery: hashKey(queryKey) });
                return result;
            }));
            // Stored only as what is still served: a series read (pinned or not) from a release refused
            // meanwhile — by a sibling in this chart or any other reader — keeps no figure.
            const refused = knownRefusedReleases(queryClient);
            return results.map((result, index) => {
                const series = companiesSeries[index];
                const refusedBy = result.series ? companiesSeriesRefusedBy(series, result, refused) : null;
                return refusedBy === null ? result : companiesSeriesWithdrawn(series, refusedBy);
            });
        },
        enabled: enabled && hasChart && hasCompaniesSeries,
        staleTime: (query) => query.state.data?.some(result => result.retryable) ? 0 : convertDaysToMs(1),
        gcTime: convertDaysToMs(3),
    });

    const {
        data: commitmentsSeriesData,
        isLoading: isLoadingCommitmentsData,
        error: commitmentsDataError,
    } = useQuery({
        queryKey: ["chart-data-commitments", commitmentsSeriesInputsHash],
        queryFn: () => fetchCommitmentsAnalytics(commitmentsSeriesInputs),
        enabled: enabled && hasChart && hasCommitmentsSeries,
        staleTime: convertDaysToMs(1),
        gcTime: convertDaysToMs(3),
    });

    // Merge server data, static series, and calculated/custom series
    const computedSeries = useMemo(() => {
        if (!chart)
            return undefined as
                | undefined
                | {
                    map: Map<SeriesId, AnalyticsSeries>;
                    calcWarnings: ValidationResult["warnings"];
                    insWarnings: ValidationResult["warnings"];
                };

        const map = new Map<SeriesId, AnalyticsSeries>();
        const insWarnings: DataValidationError[] = [];

        if (serverChartData) {
            serverChartData.forEach((data) => {
                map.set(data.seriesId, data);
            });
        }

        if (staticServerChartData) {
            const staticServerChartDataMap = staticServerChartData.reduce(
                (acc, data) => {
                    acc.set(data.seriesId, data);
                    return acc;
                },
                new Map<string, AnalyticsSeries>()
            );

            staticSeries.forEach((series) => {
                if (series.seriesId) {
                    const data = staticServerChartDataMap.get(series.seriesId);
                    if (data) {
                        map.set(series.id, {
                            ...data,
                            seriesId: series.id,
                            yAxis: {
                                ...data.yAxis,
                                unit: series.unit || data.yAxis.unit,
                            },
                        });
                    }
                }
            });
        }

        if (insSeriesResults) {
            insSeriesResults.forEach((result) => {
                insWarnings.push(...result.warnings);
                if (result.series) {
                    map.set(result.series.seriesId, result.series);
                }
            });
        }

        if (commitmentsSeriesData) {
            commitmentsSeriesData.forEach((seriesData) => {
                map.set(seriesData.seriesId, {
                    seriesId: seriesData.seriesId,
                    xAxis: seriesData.xAxis as AnalyticsSeries["xAxis"],
                    yAxis: seriesData.yAxis as AnalyticsSeries["yAxis"],
                    data: seriesData.data.map((point) => ({ x: point.x, y: point.y })),
                });
            });
        }

        if (companiesSeriesResults) {
            companiesSeriesResults.forEach((result) => {
                insWarnings.push(...result.warnings);
                if (result.series) {
                    map.set(result.series.seriesId, result.series);
                }
            });
        }
        // Whatever a read cached before: a series read from, or pinned to, a refused release draws nothing, said.
        companiesSeries.forEach((series) => {
            if (!map.has(series.id)) return;
            const result = companiesSeriesResults?.find((item) => item.series?.seriesId === series.id);
            const refusedBy = companiesSeriesRefusedBy(series, result, refusedReleases);
            if (refusedBy === null) return;
            map.delete(series.id);
            insWarnings.push(...companiesSeriesWithdrawn(series, refusedBy).warnings);
        });

        // Include calculated/custom series (a disabled series is still read: a calculation may use it)
        const calc = calculateAllSeriesData(chart.series, map);

        // Company figures the chart cannot draw as configured (a chart type, a monthly
        // neighbour) give way, said; a saved address reaches here without the editor.
        // Judged once the calculations are built: a calculation over a disabled monthly
        // source is drawn monthly, and is a monthly neighbour like any other.
        const companiesProblems = companiesChartProblems(chart, calc.dataSeriesMap);
        companiesProblems.blocked.forEach((id) => calc.dataSeriesMap.delete(id));
        insWarnings.push(...companiesProblems.warnings);
        const calcWarnings = calc.warnings.filter((warning) => !companiesProblems.blocked.has(warning.seriesId));
        return { map: calc.dataSeriesMap, calcWarnings, insWarnings };
    }, [chart, serverChartData, staticServerChartData, staticSeries, insSeriesResults, commitmentsSeriesData, companiesSeries, companiesSeriesResults, refusedReleases]);

    const dataSeriesMap = computedSeries?.map;
    // Held to the axis the chart draws, as plotted: a disabled series read for a calculation does not set it.
    const drawn = useMemo(() => (chart && dataSeriesMap ? drawnSeriesIds(chart, dataSeriesMap) : undefined), [chart, dataSeriesMap]);

    // Validate the data (base validation + calculation warnings)
    const validationResult = useMemo(() => {
        if (!dataSeriesMap) return null;
        const base = validateAnalyticsSeries(dataSeriesMap, drawn);
        const calculationWarnings = computedSeries?.calcWarnings ?? [];
        const insWarnings = computedSeries?.insWarnings ?? [];
        const calcWarningsResult =
            calculationWarnings.length > 0
                ? ({
                    isValid: true,
                    errors: [],
                    warnings: calculationWarnings,
                } as ValidationResult)
                : null;
        const insWarningsResult =
            insWarnings.length > 0
                ? ({
                    isValid: true,
                    errors: [],
                    warnings: insWarnings,
                } as ValidationResult)
                : null;
        return combineValidationResults(base, calcWarningsResult, insWarningsResult);
    }, [dataSeriesMap, computedSeries, drawn]);

    // Sanitize invalid points if needed
    const sanitizedDataSeriesMap = useMemo(() => {
        if (!dataSeriesMap || !validationResult) return dataSeriesMap;

        if (!validationResult.isValid || validationResult.warnings.length > 0) {
            return sanitizeAnalyticsSeries(dataSeriesMap, validationResult, drawn);
        }

        return dataSeriesMap;
    }, [dataSeriesMap, validationResult, drawn]);

    return {
        dataSeriesMap: sanitizedDataSeriesMap,
        isLoadingData: isLoadingData || isLoadingStaticData || isLoadingInsData || isLoadingCommitmentsData || isLoadingCompaniesData,
        dataError: dataError || staticDataError || insDataError || commitmentsDataError || companiesDataError,
        validationResult,
        canRetryInsData: insSeriesResults?.some(result => result.retryable) ?? false,
        retryInsData,
        isRetryingInsData,
        canRetryCompaniesData: companiesSeriesResults?.some(result => result.retryable) ?? false,
        retryCompaniesData,
        isRetryingCompaniesData,
    };
}

function getAnalyticsInputHash(analyticsInputs: AnalyticsInput[]) {
    if (analyticsInputs.length === 0) return "";
    const payloadHash = analyticsInputs
        .sort((a, b) => a.seriesId.localeCompare(b.seriesId))
        .reduce((acc, input) => {
            return acc + input.seriesId + "::" + JSON.stringify(input.filter);
        }, "");
    return generateHash(payloadHash);
}

function getStaticSeriesInputHash(seriesIds: string[]) {
    if (seriesIds.length === 0) return "";
    const payloadHash = seriesIds
        .sort((a, b) => a.localeCompare(b))
        .reduce((acc, input) => acc + input, "");
    return generateHash(payloadHash);
}

function getInsSeriesInputHash(seriesList: InsSeriesConfiguration[]) {
    if (seriesList.length === 0) return "";
    const payloadHash = seriesList
        .sort((a, b) => a.id.localeCompare(b.id))
        .reduce((acc, series) => acc + series.id + "::" + JSON.stringify(series), "");
    return generateHash(payloadHash);
}

function getCompaniesSeriesInputHash(seriesList: CompaniesAnalyticsSeriesConfiguration[]) {
    if (seriesList.length === 0) return "";
    // What the read depends on, not the label or colour: renaming a series reads nothing again.
    const payloadHash = [...seriesList]
        .sort((a, b) => a.id.localeCompare(b.id))
        .reduce((acc, series) => acc + series.id + "::" + JSON.stringify([series.metric, series.period, series.scope, series.referenceYear, series.cohortMode, series.release]), "");
    return generateHash(payloadHash);
}

function getCommitmentsSeriesInputHash(inputs: CommitmentsAnalyticsInput[]) {
    if (inputs.length === 0) return "";
    const payloadHash = inputs
        .sort((a, b) => String(a.seriesId ?? "").localeCompare(String(b.seriesId ?? "")))
        .reduce((acc, input) => acc + (input.seriesId ?? "") + "::" + input.metric + "::" + JSON.stringify(input.filter), "");
    return generateHash(payloadHash);
}

/**
 * The series a chart draws: every one read that is not explicitly disabled (an id
 * the chart does not list stays drawn, as before). A disabled series is still read
 * for the calculations that use it, but it neither sets the x-axis nor is held to it.
 */
function drawnSeriesIds(chart: Pick<Chart, "series">, dataSeriesMap: ReadonlyMap<SeriesId, AnalyticsSeries>): Set<SeriesId> {
    const disabled = new Set(chart.series.filter((series) => series.enabled === false).map((series) => series.id));
    return new Set([...dataSeriesMap.keys()].filter((seriesId) => !disabled.has(seriesId)));
}

export interface ChartDataResult<T> {
    data: T;
    unitMap: UnitMap;
    validation: ValidationResult;
}

/**
 * Processes and validates time-series data in a single pass.
 * Returns data, unit map, and complete validation results.
 */
export function convertToTimeSeriesData(
    dataSeriesMap: Map<SeriesId, AnalyticsSeries>,
    chart: Chart
): ChartDataResult<TimeSeriesDataPoint[]> {
    if (dataSeriesMap.size === 0) {
        return {
            data: [],
            unitMap: new Map<SeriesId, Unit>(),
            validation: { isValid: true, errors: [], warnings: [] }
        };
    }

    // Build a quick lookup from series id -> series configuration (for per-series x-label transforms)
    const seriesMap = chart.series.reduce(
        (acc, series) => {
            acc[series.id] = series;
            return acc;
        },
        {} as Record<SeriesId, Series>
    );

    // Only what is drawn sets the axis and its periods. A disabled series stays in the
    // map for the calculations that read it, but a disabled monthly source must neither
    // turn an annual chart monthly nor bring back years outside the chart's range.
    const drawnIds = drawnSeriesIds(chart, dataSeriesMap);
    const drawnSeriesMap = new Map([...dataSeriesMap].filter(([seriesId]) => drawnIds.has(seriesId)));

    const insDependentIds = getCompleteOperandSeriesIds(chart.series);
    // Infer x-axis semantics from the first drawn series. Server provides xAxis.unit and x values as strings.
    const xUnit = getXAxisUnit(drawnSeriesMap);
    const isMonth = xUnit === 'month';
    const isQuarter = xUnit === 'quarter';
    const isYear = xUnit === 'year';
    // Company figures reach back to 2008: a budget series that starts in 2016 has no
    // value for the years before — a gap, not 0 lei. Each such series is drawn over its own years.
    const companiesIds = getCompaniesDependentSeriesIds(chart.series);
    const ownYears = new Map<SeriesId, { first: number; last: number }>();
    if (isYear && [...drawnSeriesMap.keys()].some((id) => companiesIds.has(id))) {
        drawnSeriesMap.forEach((series, id) => {
            const years = series.data.map((point) => Number(point.x)).filter(Number.isFinite);
            if (years.length > 0) ownYears.set(id, { first: Math.min(...years), last: Math.max(...years) });
        });
    }

    // Per-series x-axis label transformation (strip configured prefix if present)
    const transformXLabel = (seriesId: SeriesId, raw: string): string => {
        const input = String(raw).trim();
        const series = seriesMap[seriesId] as Series | undefined;
        const prefix = series?.config?.xAxisPrefixToRemove;
        if (prefix && input.startsWith(prefix)) {
            return input.slice(prefix.length);
        }
        return input;
    };

    // Index once: explicit gaps can add buckets even when the fact series is sparse.
    const indexedSeries = new Map([...drawnSeriesMap].map(([id, series]) => {
        const points = new Map<string, AnalyticsSeries['data'][number]>();
        for (const point of series.data) {
            const label = transformXLabel(id, point.x);
            if (!points.has(label)) points.set(label, point);
        }
        return [id, { points, missing: new Set((series.missingPeriods ?? []).map(label => transformXLabel(id, label))) }];
    }));

    // Collect x-buckets (preserve display labels after per-series transforms)
    const buckets = new Set<string>();
    drawnSeriesMap.forEach((series, seriesId) => {
        [...series.data.map(point => point.x), ...(series.missingPeriods ?? [])].forEach((x) => {
            const label = transformXLabel(seriesId, String(x));
            if (label !== '' && label !== 'NaN') buckets.add(label);
        });
    });

    // Sort buckets depending on unit
    const sortedBuckets = Array.from(buckets).sort((a, b) => {
        if (isYear) return Number(a) - Number(b);
        if (isQuarter) {
            const quarterA = parseQuarter(a);
            const quarterB = parseQuarter(b);
            const yearA = quarterA.y ?? 0;
            const yearB = quarterB.y ?? 0;
            if (yearA !== yearB) return yearA - yearB;
            const qa = quarterA.q ?? 0;
            const qb = quarterB.q ?? 0;
            return qa - qb;
        }
        if (isMonth) {
            const pa = parseMonth(a).m ?? 0;
            const pb = parseMonth(b).m ?? 0;
            // If include year prefix, sort by year then month
            const ya = parseMonth(a).y ?? 0;
            const yb = parseMonth(b).y ?? 0;
            if (ya !== yb) return ya - yb;
            return pa - pb;
        }
        return String(a).localeCompare(String(b));
    });
    // For year we can respect chart yearRange
    const filteredBuckets = isYear
        ? sortedBuckets.filter((label) => {
            const n = Number(label);
            const start = chart.config.yearRange?.start ?? (Number(sortedBuckets[0]) || defaultYearRange.start);
            const end = chart.config.yearRange?.end ?? (Number(sortedBuckets[sortedBuckets.length - 1]) || defaultYearRange.end);
            return Number.isFinite(n) && n >= start && n <= end;
        })
        : sortedBuckets;

    const unitMap = new Map<SeriesId, Unit>();

    const warnings: DataValidationError[] = [];
    const errors: DataValidationError[] = [];

    // Validate input data structure
    if (!chart.config) {
        errors.push({
            type: 'missing_data',
            seriesId: 'chart',
            message: 'Chart configuration is missing or invalid'
        });
    }

    const isRelative = chart.config.showRelativeValues ?? false;
    const data = filteredBuckets.map((bucketLabel) => {
        // Build a plain record first to avoid mutating a fully-cast object
        const row: Record<SeriesId, DataPointPayload> = Object.create(null);

        drawnSeriesMap.forEach((seriesData, seriesId) => {
            const indexed = indexedSeries.get(seriesId);
            if (indexed?.missing.has(bucketLabel)) return;
            const match = indexed?.points.get(bucketLabel);
            if (!match && (insDependentIds.has(seriesId) || seriesData.missingPeriods != null)) return;
            const own = ownYears.get(seriesId);
            if (!match && own && (Number(bucketLabel) < own.first || Number(bucketLabel) > own.last)) return;
            const initialValue = match?.y ?? 0;
            const initialUnit = seriesData.yAxis.unit || "";
            const detail = match && !isRelative ? seriesData.pointDetails?.[match.x] : undefined;

            const series = seriesMap[seriesId];

            unitMap.set(seriesId, initialUnit);
            row[seriesId] = {
                id: seriesId,
                series,
                year: isYear ? Number(bucketLabel) : bucketLabel,
                originalLabel: match?.x ?? bucketLabel,
                value: initialValue,
                unit: initialUnit,
                initialValue,
                initialUnit,
                ...(detail ? { exact: detail.exact, ...(detail.note ? { note: detail.note } : {}) } : {}),
            };
        });

        if (isRelative) {
            // Per-unit baseline by first series (in chart order) for that unit and year
            const firstSeriesMap = new Map<Unit, { value: number | undefined; isIns: boolean }>();
            let unknownBaselineSeen = false;
            chart.series.filter(series => series.enabled).forEach((series) => {
                const d = dataSeriesMap.get(series.id);
                const unit = d?.yAxis.unit || (insDependentIds.has(series.id) ? series.unit : '') || '';
                if (!d && insDependentIds.has(series.id) && !unit) {
                    unknownBaselineSeen = true;
                    return;
                }
                if (!firstSeriesMap.has(unit)) {
                    const indexed = indexedSeries.get(series.id);
                    const missing = indexed?.missing.has(bucketLabel) ?? false;
                    const point = indexed?.points.get(bucketLabel);
                    firstSeriesMap.set(unit, { value: unknownBaselineSeen || missing ? undefined : point?.y, isIns: unknownBaselineSeen || d?.missingPeriods != null || insDependentIds.has(series.id) });
                }
            });

            Object.keys(row).forEach((sid) => {
                const seriesId = sid as SeriesId;
                const payload = row[seriesId];
                const baseline = firstSeriesMap.get(payload.unit);
                const base = baseline?.value ?? 0;
                if ((baseline?.isIns || dataSeriesMap.get(seriesId)?.missingPeriods != null || insDependentIds.has(seriesId)) && (!Number.isFinite(baseline?.value) || base === 0)) {
                    delete row[seriesId];
                    warnings.push({ type: 'missing_data', seriesId, message: t`The relative comparison has no usable baseline for this period.` });
                    return;
                }

                if (base === 0 || !Number.isFinite(base)) {
                    warnings.push({
                        type: "auto_adjusted_value",
                        seriesId,
                        message: `Relative base is ${base}. Auto-set ${seriesId} to 0% for ${bucketLabel}.`,
                        value: { base, year: row[seriesId].year, unit: payload.initialUnit },
                    });
                    payload.value = 0;
                    payload.unit = "%";
                    unitMap.set(seriesId, "%");
                } else {
                    const computed = (payload.value / base) * 100;
                    if (!Number.isFinite(computed) && (baseline?.isIns || dataSeriesMap.get(seriesId)?.missingPeriods != null || insDependentIds.has(seriesId))) {
                        delete row[seriesId];
                        warnings.push({ type: 'missing_data', seriesId, message: t`The relative comparison cannot be represented as a finite value.` });
                        return;
                    }
                    if (!Number.isFinite(computed)) {
                        warnings.push({
                            type: "auto_adjusted_value",
                            seriesId,
                            message: `Computed relative value not finite (${bucketLabel}). Auto-set ${seriesId} to 0%.`,
                            value: { base, value: payload.value, year: row[seriesId].year },
                        });
                    }
                    payload.value = Number.isFinite(computed) ? computed : 0;
                    payload.unit = "%";
                    unitMap.set(seriesId, "%");
                }
            });
        }

        const dataPoint: TimeSeriesDataPoint = Object.assign(row, { year: isYear ? Number(bucketLabel) : bucketLabel });
        return dataPoint;
    });

    // Validate processed data points
    data.forEach((point, index) => {
        Object.keys(point).forEach(key => {
            if (key !== 'year') {
                const payload = point[key as SeriesId];
                if (payload && (typeof payload.value !== 'number' || !Number.isFinite(payload.value))) {
                    warnings.push({
                        type: 'invalid_y_value',
                        seriesId: key,
                        message: `Processed value is invalid for year ${point.year}. This may cause chart rendering issues.`,
                        pointIndex: index,
                        value: payload.value
                    });
                }
            }
        });
    });

    const validation: ValidationResult = {
        isValid: errors.length === 0,
        errors,
        warnings
    };

    return { data, unitMap, validation };
}


/**
 * Converts a period string (YYYY, YYYY-MM, YYYY-Qx) to a Date object.
 * This is useful for comparing periods of different granularities.
 * @param period The period string.
 * @param boundary Whether to return the start or end of the period.
 * @returns A Date object, or null if the format is invalid.
 */
function periodToDate(period: string, boundary: "start" | "end"): Date | null {
    if (typeof period !== 'string') return null;
    const trimmedPeriod = period.trim();

    // YYYY
    const yearMatch = trimmedPeriod.match(/^(\d{4})$/);
    if (yearMatch) {
        const year = parseInt(yearMatch[1], 10);
        if (boundary === "start") return new Date(Date.UTC(year, 0, 1));
        return new Date(Date.UTC(year, 11, 31, 23, 59, 59, 999));
    }

    // YYYY-MM
    const monthMatch = trimmedPeriod.match(/^(\d{4})-(\d{2})$/);
    if (monthMatch) {
        const year = parseInt(monthMatch[1], 10);
        const month = parseInt(monthMatch[2], 10);
        if (month < 1 || month > 12) return null;
        if (boundary === "start") return new Date(Date.UTC(year, month - 1, 1));
        const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
        return new Date(Date.UTC(year, month - 1, lastDay, 23, 59, 59, 999));
    }

    // YYYY-Q[1-4]
    const quarterMatch = trimmedPeriod.match(/^(\d{4})-Q([1-4])$/);
    if (quarterMatch) {
        const year = parseInt(quarterMatch[1], 10);
        const quarter = parseInt(quarterMatch[2], 10);
        const startMonthIndex = (quarter - 1) * 3;
        if (boundary === "start") {
            return new Date(Date.UTC(year, startMonthIndex, 1));
        } else {
            const endMonthIndex = startMonthIndex + 2;
            const lastDay = new Date(Date.UTC(year, endMonthIndex + 1, 0)).getUTCDate();
            return new Date(Date.UTC(year, endMonthIndex, lastDay, 23, 59, 59, 999));
        }
    }

    return null;
}


/**
 * The calendar year of a period label (YYYY, YYYY-MM, YYYY-Qx, in either case) or of a date (YYYY-MM-DD), or null
 * when it has none.
 */
function periodYear(period: string): number | null {
    const fromPeriod = periodToDate(period, "start")?.getUTCFullYear();
    if (fromPeriod != null) return fromPeriod;
    const leading = /^\s*(\d{4})-/.exec(period);
    return leading ? Number(leading[1]) : null;
}


/**
 * Processes and validates aggregated data in a single pass.
 * Returns data, unit map, and complete validation results.
 *
 * A total covers the chart's year range (`config.yearRange`): a period counts by its year, whatever its
 * granularity, and a missing bound leaves that side open. A series' own period narrows it further.
 */
export function convertToAggregatedData(
    dataSeriesMap: DataSeriesMap,
    chart: Chart
): ChartDataResult<DataPointPayload[]> {
    if (!chart || !dataSeriesMap) {
        return {
            data: [],
            unitMap: new Map<SeriesId, Unit>(),
            validation: { isValid: true, errors: [], warnings: [] }
        };
    }

    const enabledSeries = chart.series.filter((s) => s.enabled);
    const insDependentIds = getCompleteOperandSeriesIds(chart.series);
    const companiesIds = getCompaniesDependentSeriesIds(chart.series);

    const unitMap = new Map<SeriesId, Unit>();
    const isRelative = chart.config.showRelativeValues ?? false;

    const nativeBaseline = dataSeriesMap.get(enabledSeries[0]?.id ?? "")?.missingPeriods != null;
    let firstSeriesValue = nativeBaseline || insDependentIds.has(enabledSeries[0]?.id ?? "") ? Number.NaN : 1;
    const warnings: DataValidationError[] = [];
    const errors: DataValidationError[] = [];

    // Validate input data
    if (!enabledSeries.length) {
        warnings.push({
            type: 'empty_series',
            seriesId: 'chart',
            message: 'No enabled series available for aggregation. Enable at least one series.'
        });
    }

    if (isRelative && insDependentIds.has(enabledSeries[0]?.id ?? "") && !dataSeriesMap.get(enabledSeries[0].id)?.data.length) {
        return { data: [], unitMap, validation: { isValid: true, errors, warnings: [{ type: 'missing_data', seriesId: enabledSeries[0].id, message: t`The relative comparison has no usable baseline for this period.` }] } };
    }

    const rangeStart = chart.config.yearRange?.start;
    const rangeEnd = chart.config.yearRange?.end;
    const hasYearRange = rangeStart != null || rangeEnd != null;
    // A label with no year (a category) cannot be judged by a range of years: it is kept.
    const inYearRange = (label: string) => {
        const year = periodYear(label);
        return year === null || ((rangeStart == null || year >= rangeStart) && (rangeEnd == null || year <= rangeEnd));
    };
    // The first series is the base of relative values: left out, it leaves the others without one.
    let baseLeftOut = false;

    const aggregateSeries = (series: Series, index: number): DataPointPayload[] => {
        const dataSeries = dataSeriesMap.get(series.id);
        const points = dataSeries?.data ?? [];
        const knownGaps = dataSeries?.missingPeriods ?? [];
        // A series that returned only gaps still goes through the range, so its gaps are said, not dropped silently.
        if (insDependentIds.has(series.id) && points.length === 0 && knownGaps.length === 0) return [];

        let filteredPoints = hasYearRange ? points.filter((point) => inYearRange(String(point.x))) : points;
        let missingPeriods = hasYearRange ? knownGaps.filter(inYearRange) : knownGaps;
        let periodString: string | undefined;

        // Use `any` for series to access the `period` property which may not be in the base Series type
        const seriesConfig = series as Series & { period?: { selection?: { interval?: { start: string; end: string }; dates?: string[] } } };

        if (seriesConfig.period?.selection?.interval) {
            const { start, end } = seriesConfig.period.selection.interval;
            periodString = start === end ? start : `${start}-${end}`;

            const startDate = periodToDate(start, "start");
            const endDate = periodToDate(end, "end");

            if (startDate && endDate) {
                const inInterval = (label: string) => {
                    const pointDate = periodToDate(label, "start");
                    return pointDate !== null && pointDate >= startDate && pointDate <= endDate;
                };
                filteredPoints = filteredPoints.filter(trend => inInterval(String(trend.x)));
                missingPeriods = missingPeriods.filter(inInterval);
            } else {
                warnings.push({
                    type: "invalid_aggregated_value",
                    seriesId: series.id,
                    message: `Invalid period interval format for aggregation: '${start}-${end}'. Aggregating all points for this series.`,
                });
            }
        } else if (seriesConfig.period?.selection?.dates) {
            const dates = new Set(seriesConfig.period.selection.dates.map((d: string) => String(d).trim()));
            periodString = seriesConfig.period.selection.dates.join(', ');
            filteredPoints = filteredPoints.filter((trend) => dates.has(String(trend.x).trim()));
            missingPeriods = missingPeriods.filter(label => dates.has(label.trim()));
        }

        // The selected years hold nothing of a series that has data in other years: it is left out and said, never drawn as 0.
        if (filteredPoints.length === 0 && missingPeriods.length === 0 && points.length + knownGaps.length > 0) {
            warnings.push({ type: 'missing_data', seriesId: series.id,
                message: companiesIds.has(series.id) ? t`No company reported this figure in the selected years.` : t`This series has no data in the selected years.` });
            return [];
        }

        // An aggregate sums every year a series has inside the chart's year range: a company figure is compared for one year only.
        if (companiesIds.has(series.id)) {
            const problem = companiesAggregateProblem(series.id, [...filteredPoints.map((point) => String(point.x)), ...missingPeriods]);
            if (problem) {
                warnings.push(problem);
                return [];
            }
        }
        if (missingPeriods.length > 0) {
            warnings.push({ type: 'missing_data', seriesId: series.id,
                message: t`Some periods are unavailable. Totals and calculations requiring them are not shown.` });
            return [];
        }
        if (insDependentIds.has(series.id) && filteredPoints.length === 0) return [];
        const totalValueRaw = filteredPoints
            .reduce((acc, trend) => acc + (Number.isFinite(trend.y) ? trend.y : 0), 0);

        if (!Number.isFinite(totalValueRaw) && insDependentIds.has(series.id)) {
            warnings.push({ type: 'invalid_aggregated_value', seriesId: series.id, message: t`The INS aggregate cannot be represented as a finite value.` });
            return [];
        }
        if (!Number.isFinite(totalValueRaw)) {
            warnings.push({
                type: "invalid_aggregated_value",
                seriesId: series.id,
                message: `Invalid aggregated value auto-set to 0 for period: ${periodString ?? 'all time'}.`,
                value: totalValueRaw,
            });
        }

        const totalValue = Number.isFinite(totalValueRaw) ? totalValueRaw : 0;

        const initialValue = totalValue;
        const initialUnit = dataSeries?.yAxis.unit || "";
        let value = initialValue;
        let unit = initialUnit;

        if (isRelative && index === 0) {
            firstSeriesValue = totalValue;
        }
        if (isRelative) {
            if (baseLeftOut) {
                warnings.push({ type: 'missing_data', seriesId: series.id, message: t`The relative comparison has no usable baseline for this period.` });
                return [];
            }
            if ((nativeBaseline || dataSeries?.missingPeriods != null || insDependentIds.has(series.id) || insDependentIds.has(enabledSeries[0]?.id ?? "")) && (firstSeriesValue === 0 || !Number.isFinite(firstSeriesValue))) {
                warnings.push({ type: 'missing_data', seriesId: series.id, message: t`The relative comparison has no usable baseline for this period.` });
                return [];
            }
            if (firstSeriesValue === 0 || !Number.isFinite(firstSeriesValue)) {
                warnings.push({
                    type: "auto_adjusted_value",
                    seriesId: series.id,
                    message: `Relative base is ${firstSeriesValue}. Auto-set value to 0 for aggregated period ${periodString ?? 'all time'}.`,
                    value: { base: firstSeriesValue, total: totalValue },
                });
                value = 0;
            } else {
                const computed = (totalValue / firstSeriesValue) * 100;
                if (!Number.isFinite(computed) && (nativeBaseline || dataSeries?.missingPeriods != null || insDependentIds.has(series.id) || insDependentIds.has(enabledSeries[0]?.id ?? ""))) {
                    warnings.push({ type: 'missing_data', seriesId: series.id, message: t`The relative comparison cannot be represented as a finite value.` });
                    return [];
                }
                if (!Number.isFinite(computed)) {
                    warnings.push({
                        type: "auto_adjusted_value",
                        seriesId: series.id,
                        message: `Computed relative value not finite. Auto-set to 0 for ${periodString ?? 'all time'}.`,
                        value: { base: firstSeriesValue, total: totalValue },
                    });
                }
                value = Number.isFinite(computed) ? computed : 0;
            }
            unit = "%";
        }

        unitMap.set(series.id, unit);
        // A single-year company figure keeps its exact value for the tooltip.
        const onlyPoint = filteredPoints.length === 1 ? filteredPoints[0] : undefined;
        const detail = !isRelative && onlyPoint ? dataSeries?.pointDetails?.[onlyPoint.x] : undefined;

        const aggregatedDataPoint: DataPointPayload = {
            id: series.id,
            year: periodString ?? "Aggregated",
            originalLabel: periodString ?? "Aggregated",
            series,
            value,
            unit,
            initialValue,
            initialUnit,
            ...(detail ? { exact: detail.exact, ...(detail.note ? { note: detail.note } : {}) } : {}),
        };

        return [aggregatedDataPoint];
    };

    const data = enabledSeries.flatMap((series: Series, index: number) => {
        const point = aggregateSeries(series, index);
        // Whatever leaves the first series out leaves the others without a base for relative values.
        if (index === 0 && point.length === 0) baseLeftOut = true;
        return point;
    });

    // Validate final aggregated data
    data.forEach((point, index) => {
        if (typeof point.value !== 'number' || !Number.isFinite(point.value)) {
            warnings.push({
                type: 'invalid_aggregated_value',
                seriesId: point.id,
                message: `Final aggregated value is invalid. This will affect chart display.`,
                pointIndex: index,
                value: point.value
            });
        }
    });

    const validation: ValidationResult = {
        isValid: errors.length === 0,
        errors,
        warnings
    };

    return { data, unitMap, validation };
}
