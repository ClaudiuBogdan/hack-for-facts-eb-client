import { isSeriesInGroupWorkspace } from '@/components/maps/advanced-map-analytics/advanced-map-analytics-series-utils';
import { buildActiveMapRenderUnitContext } from '@/features/advanced-map-analytics/components/map-analytics-render-units';
import type { PublicMapViewport } from '@/features/advanced-map-analytics/hooks/use-public-map-viewport';
import type { MapEntitySelection } from '@/features/advanced-map-analytics/types/map-entity-selection';
import type { AdvancedMapDatasetJsonItem } from '@/features/advanced-map-datasets/types';
import type { useAdvancedMapAnalyticsBins } from '@/hooks/useAdvancedMapAnalyticsBins';
import type { MapViewType } from '@/hooks/useGeoJson';
import { readMapDecimal } from '@/lib/map-series/decimal';
import {
  applyServerGroupValue,
  type FinancialMapGroupValuesBySeriesId,
  type ServerGroupAggregate,
} from '@/lib/map-series/financial-groups';
import { aggregateGroupMembers, seriesGroupAggregation } from '@/lib/map-series/group-aggregate';
import type {
  MapSeriesDomainCache,
  MapSeriesVector,
  MapSeriesVectorCache,
  MapSeriesWarning,
} from '@/lib/map-series/interfaces';
import type {
  AdvancedMapAnalyticsUrlState,
  MapGroupWorkspace,
  MapSupportedSeries,
} from '@/schemas/advanced-map-analytics';
import type { Currency, ReportPeriodInputZ, SeriesConfiguration } from '@/schemas/charts';

/** The override props of `MapAnalyticsPublicPreviewCard`, with their names and types. */
export interface MapViewerOverrides {
  readonly reportPeriodOverride?: ReportPeriodInputZ;
  readonly selectedYearOverride?: number;
  readonly reportTypeOverride?: SeriesConfiguration['filter']['report_type'];
  readonly normalizationOverride?: 'total' | 'per_capita';
  readonly currencyOverride?: Currency;
  readonly inflationAdjustedOverride?: boolean;
  readonly mapNameOverride?: string;
  readonly mapZoomOverride?: number;
  readonly mapCenterOverride?: [number, number];
  readonly mapViewType?: MapViewType;
  readonly onMapViewportChange?: (nextViewport: PublicMapViewport) => void;
  readonly onEntityCuiSelect?: (selection: MapEntitySelection) => void;
  /** A group workspace drawn as an outline while none is active. */
  readonly outlineGroupWorkspaceId?: string;
}

export type MapViewerSource =
  | { readonly kind: 'public'; readonly publicId: string }
  | {
      readonly kind: 'state';
      readonly state: AdvancedMapAnalyticsUrlState;
      readonly overrides?: MapViewerOverrides;
      /** The card's `mapDescription`: a map state carries no description of its own. */
      readonly description?: string;
    };

/** A series readers can pick: an enabled series of the map's view. */
export interface MapViewerSeries {
  readonly id: string;
  readonly label: string;
  readonly unit: string | undefined;
  readonly definition: MapSupportedSeries;
}

/** An uploaded dataset's note for one UAT (text, link or Markdown). */
export type MapViewerNote = AdvancedMapDatasetJsonItem;

/**
 * A group's total. `filtered`: the map's saved value filters remove the group, so it has no value (and no colour);
 * its counts and status stay those of its members.
 */
export type MapViewerGroupAggregate = ServerGroupAggregate & { readonly filtered?: true };

/** The palette and classes of the active bins preset. */
export type MapViewerBins = Pick<
  ReturnType<typeof useAdvancedMapAnalyticsBins>,
  'activeBinsPreset' | 'binsClassification' | 'binsCanApply' | 'activeNoDataConfig'
>;

export interface MapViewerModel {
  readonly title: string;
  readonly description: string;
  readonly series: readonly MapViewerSeries[];
  readonly activeSeriesId: string | undefined;
  readonly activeGroupWorkspace: MapGroupWorkspace | undefined;
  /** The active series' values by SIRUTA as the map shows them: value filters applied, group values on their members. */
  readonly valuesBySiruta: MapSeriesVector;
  /** One entry for every group of the active group set, with or without a total, for the active series. */
  readonly groupAggregates: Map<string, MapViewerGroupAggregate>;
  /** Classified by group id when a group set is active, by SIRUTA otherwise. */
  readonly bins: MapViewerBins;
  readonly notesBySiruta: Map<string, MapViewerNote>;
  readonly warnings: readonly MapSeriesWarning[];
  readonly status: 'loading' | 'ready' | 'unavailable' | 'error';
  /** The state the viewer shows, after the source's overrides. */
  readonly mapState: AdvancedMapAnalyticsUrlState;
  readonly mapViewType: MapViewType;
}

/** The enabled series of the active group set's view, as the editor lists them: a series belongs to one set, or to none. */
export function selectViewSeries(
  series: readonly MapSupportedSeries[],
  activeGroupWorkspaceId: string | undefined,
): MapSupportedSeries[] {
  return series.filter((entry) => entry.enabled && isSeriesInGroupWorkspace(entry, activeGroupWorkspaceId));
}

/** The requested series, else the saved one, else the view's first; never a series outside the view (ME-40). */
export function resolveViewerActiveSeriesId(params: {
  viewSeries: readonly MapSupportedSeries[];
  savedActiveSeriesId: string | undefined;
  requestedSeriesId?: string;
}): string | undefined {
  const inView = (id: string | undefined) => id !== undefined && params.viewSeries.some((series) => series.id === id);
  if (inView(params.requestedSeriesId)) return params.requestedSeriesId;
  if (inView(params.savedActiveSeriesId)) return params.savedActiveSeriesId;
  return params.viewSeries[0]?.id;
}

interface GroupAggregateInputs {
  readonly workspace: MapGroupWorkspace;
  readonly seriesById: ReadonlyMap<string, MapSupportedSeries>;
  readonly unfilteredValuesBySeriesId: MapSeriesVectorCache;
  readonly unitsBySeriesId: ReadonlyMap<string, string | undefined>;
  readonly groupValuesBySeriesId: FinancialMapGroupValuesBySeriesId;
}

/** A grouped series has its group values already; its members are counted from its source, as its value was made. */
function groupedSeriesAggregate(
  inputs: GroupAggregateInputs,
  series: Extract<MapSupportedSeries, { type: 'map-grouped-value-series' }>,
  group: MapGroupWorkspace['groups'][number],
): ServerGroupAggregate {
  const counts = aggregateGroupMembers({
    memberCodes: group.memberSirutaCodes,
    values: inputs.unfilteredValuesBySeriesId.get(series.sourceSeriesId),
    aggregation: 'sum',
  });
  const value = readMapDecimal(inputs.unfilteredValuesBySeriesId.get(series.id)?.get(group.id));
  if (value !== undefined && counts.membersWithValue > 0) {
    return { ...counts, value, status: counts.membersWithValue === counts.memberCount ? 'complete' : 'partial' };
  }
  const source = inputs.seriesById.get(series.sourceSeriesId);
  const notAdditive = series.aggregation === 'sum'
    && seriesGroupAggregation(source, inputs.unitsBySeriesId.get(series.sourceSeriesId)) === 'not_additive';
  const unavailableReason = inputs.groupValuesBySeriesId.get(series.sourceSeriesId)?.get(group.id)?.unavailableReason;
  return {
    ...counts,
    value: undefined,
    status: notAdditive ? 'not_additive' : 'empty',
    ...(unavailableReason ? { unavailableReason } : {}),
  };
}

/**
 * The active series' total for every group of the active set. Values and member counts both come from the values
 * before value filters; a member without a value is counted, never read as zero; a per-inhabitant group takes the
 * server's value.
 */
export function buildGroupAggregates(params: GroupAggregateInputs & {
  readonly activeSeries: MapSupportedSeries | undefined;
  readonly domainsBySeriesId: MapSeriesDomainCache;
}): Map<string, ServerGroupAggregate> {
  const aggregates = new Map<string, ServerGroupAggregate>();
  const series = params.activeSeries;
  if (!series) return aggregates;

  const domain = params.domainsBySeriesId.get(series.id);
  for (const group of params.workspace.groups) {
    if (domain?.type === 'group' && series.type === 'map-grouped-value-series' && domain.groupWorkspaceId === params.workspace.id) {
      aggregates.set(group.id, groupedSeriesAggregate(params, series, group));
      continue;
    }
    if (domain?.type === 'group') {
      // A calculation over grouped series has group values but no member values to count; another set's series has neither.
      const memberCount = group.memberSirutaCodes.length;
      const value = domain.groupWorkspaceId === params.workspace.id
        ? readMapDecimal(params.unfilteredValuesBySeriesId.get(series.id)?.get(group.id))
        : undefined;
      aggregates.set(group.id, value === undefined
        ? { value: undefined, membersWithValue: 0, memberCount, status: 'empty' }
        : { value, membersWithValue: memberCount, memberCount, status: 'complete' });
      continue;
    }
    const aggregation = seriesGroupAggregation(series, params.unitsBySeriesId.get(series.id));
    const aggregate = aggregateGroupMembers({
      memberCodes: group.memberSirutaCodes,
      values: params.unfilteredValuesBySeriesId.get(series.id),
      aggregation,
    });
    aggregates.set(group.id, aggregation === 'server'
      ? applyServerGroupValue({
          aggregate,
          groupValuesBySeriesId: params.groupValuesBySeriesId,
          seriesId: series.id,
          groupWorkspaceId: params.workspace.id,
          groupId: group.id,
        })
      : aggregate);
  }
  return aggregates;
}

/**
 * Drops the value of every group the editor leaves blank under the saved value filters. The editor's own rule decides:
 * its render units, built from the filtered values with the same unit, give such a group no value.
 */
export function hideFilteredGroups(params: {
  readonly aggregates: Map<string, ServerGroupAggregate>;
  readonly workspace: MapGroupWorkspace;
  readonly activeSeries: MapSupportedSeries | undefined;
  readonly valuesBySeriesId: MapSeriesVectorCache;
  readonly mapValuesBySeriesId: MapSeriesVectorCache;
  readonly unfilteredValuesBySeriesId: MapSeriesVectorCache;
  readonly domainsBySeriesId: MapSeriesDomainCache;
  readonly unitsBySeriesId: ReadonlyMap<string, string | undefined>;
  readonly groupValuesBySeriesId: FinancialMapGroupValuesBySeriesId;
}): Map<string, MapViewerGroupAggregate> {
  const series = params.activeSeries;
  if (!series) return params.aggregates;
  const editorUnits = buildActiveMapRenderUnitContext({
    activeSeriesId: series.id,
    activeSeries: series,
    activeSeriesUnit: params.unitsBySeriesId.get(series.id),
    activeGroupWorkspaceId: params.workspace.id,
    groupWorkspaces: [params.workspace],
    valuesBySeriesId: params.valuesBySeriesId,
    mapValuesBySeriesId: params.mapValuesBySeriesId,
    unfilteredValuesBySeriesId: params.unfilteredValuesBySeriesId,
    domainsBySeriesId: params.domainsBySeriesId,
    groupValuesBySeriesId: params.groupValuesBySeriesId,
  })?.renderUnitsById;
  if (!editorUnits) return params.aggregates;

  const visible = new Map<string, MapViewerGroupAggregate>();
  for (const [groupId, aggregate] of params.aggregates) {
    const editorUnit = editorUnits.get(groupId);
    visible.set(groupId, aggregate.value !== undefined && editorUnit && editorUnit.value === undefined
      ? { ...aggregate, value: undefined, filtered: true }
      : aggregate);
  }
  return visible;
}
