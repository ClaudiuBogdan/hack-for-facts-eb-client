import { plural, t } from '@lingui/core/macro'
import type { MapSeriesWarning } from '@/lib/map-series/interfaces'
import { isRefusedSeriesWarning } from '@/lib/map-series/refused-series'

const isAbove0 = (value: unknown): value is number => typeof value === 'number' && value > 0

/**
 * What the server's `BUDGET_MAP_COVERAGE` counts, in words. Budgets of a larger territory have no place on a map of
 * UATs (a note: every such map has some); unmatched budgets and places without a value are a problem of the data.
 */
export function budgetCoverageTexts(details: MapSeriesWarning['details']): { readonly problems: readonly string[]; readonly notes: readonly string[] } {
  const unavailable = Array.isArray(details?.unavailableTerritories) ? details.unavailableTerritories.length : 0
  const problems: string[] = []
  if (isAbove0(details?.unresolvedRows)) problems.push(t`Some budgets couldn't be matched to a place on the map.`)
  if (unavailable > 0) {
    problems.push(
      plural(unavailable, {
        one: '# place has no value because data is missing for some years.',
        other: '# places have no value because data is missing for some years.',
      }),
    )
  }
  const notes = isAbove0(details?.outsideViewRows)
    ? [t`Some budgets aren't on the map because they belong to a larger territory: a county, a region or Bucharest, which is drawn by sector.`]
    : []
  return { problems, notes }
}

/** A warning in the site's words, by its code; null for what only the editor needs, undefined for a code without words yet. */
export function knownWarningText({ type, details }: Pick<MapSeriesWarning, 'type' | 'details'>): string | null | undefined {
  // Not „no values”: the data may exist, it is not given for the series as it was saved.
  if (isRefusedSeriesWarning({ type })) return t`Serie indisponibilă`
  switch (type) {
    case 'bins_auto_regenerated':
    case 'bins_large_count':
      return null
    case 'missing_dependency':
    case 'missing_grouping':
    case 'invalid_grouped_series':
    case 'domain_mismatch':
      return t`Part of this series could not be calculated.`
    case 'undefined_merge_result':
      return t`Some values could not be calculated.`
    case 'divide_by_zero':
      return t`Some values divide by zero and are left out.`
    case 'mixed_unit':
    case 'ins_mixed_units':
      return t`This series mixes different units.`
    case 'sparse_coverage':
      return t`Few UATs have a value for this series.`
    case 'missing_population':
      return t`Population is missing for some UATs.`
    case 'missing_dataset_code':
    case 'ins_dataset_missing':
      return t`The INS dataset could not be found.`
    case 'ins_no_observations':
    case 'ins_no_siruta_values':
      return t`INS has no values for this selection.`
    case 'invalid_row':
      return t`Some rows of the uploaded data were skipped.`
    case 'duplicate_row':
      return t`The uploaded data has duplicate rows.`
    case 'value_filter_no_matches':
      return t`The map's filters leave out every UAT.`
    case 'value_filter_invalid_rule':
    case 'value_filter_missing_series':
    case 'value_filter_missing_active_series':
    case 'value_filter_stats_invalid_parameters':
    case 'value_filter_stats_insufficient_sample':
    case 'value_filter_stats_zero_variance':
    case 'value_filter_stats_no_defined_values':
      return t`A filter of this map could not be applied.`
    case 'bins_invalid_config':
    case 'bins_no_active_series':
    case 'bins_active_preset_missing':
    case 'bins_empty_defined_values':
      return t`The map's colour classes could not be applied.`
    case 'BUDGET_MAP_COVERAGE': {
      const { problems, notes } = budgetCoverageTexts(details)
      return [...problems, ...notes].join(' ') || null
    }
    default:
      return undefined
  }
}

/** The same, for a reader: a code without words (a newer server code) keeps the message it came with. */
export function warningText(warning: Pick<MapSeriesWarning, 'type' | 'message' | 'details'>): string | null {
  const known = knownWarningText(warning)
  return known === undefined ? warning.message : known
}
