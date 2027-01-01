import { entityInsSourceSearchSchema } from "@/lib/ins/entity-source-search";
import { monthSearchValue, textSearchValue } from "@/lib/router-search";
import { z } from "zod";
import { analyticsFilterSchema, currencySchema, normalizationSchema } from "@/schemas/analytics-filter-search";
import { defaultYearRange } from "@/schemas/chart-defaults";
import { lazySchema, type LazyOutput } from "@/lib/route-contract";
import { GqlReportTypeEnum } from "@/schemas/reporting";


/** A setting written as true or false. Another word is no answer: `z.coerce` read "no" as a yes. */
const booleanSetting = () => z.union([z.boolean(), z.enum(['true', 'false']).transform((value) => value === 'true')])

export const entitySearchSchema = lazySchema(() => z.object({
    lang: z
        .enum(['ro', 'en'])
        .optional()
        .describe('Optional locale for share links and metadata output.'),
    view: z
        .string()
        .optional()
        .describe('Which view to render for the entity page. Current values: main-info, contracts, commitments, ins, public-enterprises, pnrr, audit-reports, profile. Legacy values like overview, map, income-trends, and expense-trends are normalized to main-info.'),
    // The reporting period's keys are hand-edited and shared most: a value the page cannot read is dropped (the
    // page's default stands), never a crash of the whole render (a 500 for `?month=10` until 2026-11-29).
    period: z
        .enum(['YEAR', 'MONTH', 'QUARTER'])
        .optional()
        .catch(undefined)
        .describe('Reporting aggregation period. YEAR, QUARTER, or MONTH.'),
    year: z
        .coerce
        .number()
        .int()
        .min(defaultYearRange.start)
        .max(defaultYearRange.end)
        .optional()
        .catch(undefined)
        .describe(`Year filter within [${defaultYearRange.start}, ${defaultYearRange.end}]. Example: ?year=${defaultYearRange.end}`),
    month: z
        // The router reads `?month=10` as the number 10 (its search values are JSON): back to two digits.
        .preprocess(monthSearchValue, z.string().regex(/^(0[1-9]|1[0-2])$/))
        .optional()
        .catch(undefined)
        .describe('Month as two digits (01-12). Requires period=MONTH. Example: ?month=03'),
    quarter: z
        .string()
        .regex(/^Q[1-4]$/)
        .optional()
        .catch(undefined)
        .describe('Quarter as Q1..Q4. Requires period=QUARTER. Example: ?quarter=Q4'),
    report_type: GqlReportTypeEnum
        .optional()
        .describe('The reports the figures come from: DETAILED (the institution alone), SECONDARY_AGGREGATED or PRINCIPAL_AGGREGATED (with the institutions under it). Example: ?report_type=PRINCIPAL_AGGREGATED'),
    main_creditor_cui: z
        .preprocess(textSearchValue, z.string())
        .optional()
        .describe('CUI of the main creditor to filter by.'),
    expenseSearch: z
        .preprocess(textSearchValue, z.string())
        .optional()
        .describe('Full-text search term for expenses table.'),
    incomeSearch: z
        .preprocess(textSearchValue, z.string())
        .optional()
        .describe('Full-text search term for income table.'),
    analyticsChartType: z
        .enum(['bar', 'pie'])
        .optional()
        .describe('Quick analytics chart type.'),
    analyticsDataType: z
        .enum(['income', 'expense'])
        .optional()
        .describe('Quick analytics data type.'),
    mapFilters: analyticsFilterSchema.schema()
        .optional()
        .describe('Advanced heatmap filters for the Map view (see AnalyticsFilterSchema).'),
    analytics: z
        .unknown()
        .optional()
        .describe('Challenge-style budget item analytics modal state.'),
    normalization: normalizationSchema.schema()
        .optional()
        .describe('Use total or per_capita. Legacy percent_gdp redirects to total. For total_euro and per_capita_euro, prefer currency=EUR with the corresponding measure.'),
    currency: currencySchema.schema()
        .optional()
        .describe('Output currency (RON, EUR, USD). The selected currency is preserved when percent_gdp redirects to total.'),
    inflation_adjusted: booleanSetting()
        .optional()
        .describe('Adjust values for inflation (constant prices). This setting is preserved on redirect to total.'),
    show_period_growth: booleanSetting()
        .optional()
        .describe('Whether to show period-over-period growth (%) for trends.'),
    // Line items filter state (shared across all views)
    lineItemsTab: z
        .enum(['functional', 'funding', 'expenseType'])
        .optional()
        .describe('Active tab for line items: functional, funding, expenseType.'),
    selectedFundingKey: z
        .string()
        .optional()
        .describe('Selected funding key for line items.'),
    selectedExpenseTypeKey: z
        .string()
        .optional()
        .describe('Selected expense type key for line items.'),
    // Legacy treemap state kept for saved entity links
    treemapPrimary: z
        .enum(['fn', 'ec'])
        .optional()
        .describe('Treemap primary classification: fn (functional) or ec (economic).'),
    treemapPath: z
        .string()
        .optional()
        .describe('Legacy treemap drilldown path.'),
    accountCategory: z
        .enum(['ch', 'vn'])
        .optional()
        .describe("Account category: 'ch' (cheltuieli/spending) or 'vn' (venituri/revenue)."),
    treemap_account: z
        .enum(['ch', 'vn'])
        .optional()
        .describe('Challenge-style treemap account category.'),
    expense_type: z
        .string()
        .optional()
        .describe('Challenge-style expense type filter.'),
    treemap_primary: z
        .enum(['fn', 'ec'])
        .optional()
        .describe('Challenge-style treemap primary classification.'),
    treemap_depth: z
        .string()
        .optional()
        .describe('Challenge-style treemap detail depth.'),
    treemap_path: z
        .string()
        .optional()
        .describe('Challenge-style treemap drilldown path.'),
    evolution_account: z
        .enum(['ch', 'vn'])
        .optional()
        .describe('Challenge-style category evolution account category.'),
    evolution_primary: z
        .enum(['fn', 'ec'])
        .optional()
        .describe('Challenge-style category evolution primary classification.'),
    public_map: z
        .string()
        .optional()
        .describe('Challenge-style public map preview key.'),
    // Notification modal state
    notificationModal: z
        .enum(['open'])
        .optional()
        .describe('UI state for the notification modal.'),
    transferFilter: z
        .enum(['all', 'no-transfers', 'transfers-only'])
        .optional()
        .describe('Filter for transfers between institutions.'),
    advancedFilter: z
        .string()
        .optional()
        .describe('Advanced filter for line items (e.g., economic:personal, anomaly:missing).'),
    // Commitments view state
    commitments_from_month: z.coerce.number().int().min(1).max(12).optional().catch(undefined),
    commitments_to_month: z.coerce.number().int().min(1).max(12).optional().catch(undefined),
    commitments_period_page: z.coerce.number().int().min(1).max(10000).optional().catch(undefined),
    commitmentsGrouping: z
        .enum(['fn', 'ec'])
        .optional()
        .describe('Commitments table grouping dimension: fn (functional) or ec (economic).'),
    commitmentsDetailLevel: z
        .enum(['chapter', 'detailed'])
        .optional()
        .describe('Commitments table detail level: chapter (depth 2) or detailed (depth 4).'),
    commitments_grouping: z
        .string()
        .optional()
        .describe('Challenge-style commitments table grouping dimension.'),
    commitments_detail_level: z
        .string()
        .optional()
        .describe('Challenge-style commitments table detail level.'),

    ...entityInsSourceSearchSchema.shape,
    insSearch: z.preprocess(textSearchValue, z.string()).optional(),
    insRoot: z.coerce.string().optional(),
    insExplorer: z.string().optional(),
// A hand-typed or agent-built address must not fail the page: an unreadable key falls back to its default.
}), { dropUnreadableKeys: true });

export type EntitySearchSchema = LazyOutput<typeof entitySearchSchema>;
