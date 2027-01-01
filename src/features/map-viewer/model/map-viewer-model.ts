import { isSeriesInGroupWorkspace } from '@/components/maps/advanced-map-analytics/advanced-map-analytics-series-utils';
import { buildActiveMapRenderUnitContext } from '@/features/advanced-map-analytics/components/map-analytics-render-units';
import type { PublicMapViewport } from '@/features/advanced-map-analytics/hooks/use-public-map-viewport';
import type { MapEntitySelection } from '@/features/advanced-map-analytics/types/map-entity-selection';
import type { AdvancedMapDatasetJsonItem } from '@/features/advanced-map-datasets/types';
import type { useAdvancedMapAnalyticsBins } from '@/hooks/useAdvancedMapAnalyticsBins';
import type { useAdvancedMapAnalyticsSeriesData } from '@/hooks/useAdvancedMapAnalyticsSeriesData';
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
 * A group's total, before value filters. The counts are those of the members the value was made from, and absent
 * when those members' values are unknown (a grouped series whose source is not loaded, a calculation over groups):
 * never invented. `partial` is asserted only from real counts, so a value without counts is `complete`.
 * `filtered`: the map's saved value filters remove the group. Its value stays for reading, but it gets no colour:
 * anything that colours or classifies groups must read `filtered ? undefined : value`.
 */
export type MapViewerGroupAggregate = Omit<ServerGroupAggregate, 'membersWithValue' | 'memberCount'> & {
  readonly membersWithValue?: number;
  readonly memberCount?: number;
  readonly filtered?: true;
};

/** The series-data caches the table's rows are built from: every series of the view, not only the active one. */
export type MapViewerTableData = Pick<
  ReturnType<typeof useAdvancedMapAnalyticsSeriesData>,
  'valuesBySeriesId' | 'unfilteredValuesBySeriesId' | 'domainsBySeriesId' | 'groupValuesBySeriesId'
> & {
  /** Every series' unit as the values came with it (calculations' included); Analysis labels any published series. */
  readonly unitsBySeriesId?: ReadonlyMap<string, string | undefined>;
};

export const EMPTY_MAP_VIEWER_TABLE_DATA: MapViewerTableData = {
  valuesBySeriesId: new Map(),
  unfilteredValuesBySeriesId: new Map(),
  domainsBySeriesId: new Map(),
  groupValuesBySeriesId: new Map(),
};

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
  /**
   * Whether the active series is computed per UAT or per group, as the editor's render units decide it (the series'
   * domain): a group series' value is copied onto its members, so a member never shows it as its own.
   */
  readonly activeSeriesDomain: 'uat' | 'group' | undefined;
  readonly activeGroupWorkspace: MapGroupWorkspace | undefined;
  /** The active series' values by SIRUTA as the map shows them: value filters applied, group values on their members. */
  readonly valuesBySiruta: MapSeriesVector;
  /**
   * The active series' values by SIRUTA before value filters: the values its group counts and totals are made from.
   * For reading only (the details); anything that colours or classifies reads `valuesBySiruta`.
   */
  readonly unfilteredValuesBySiruta: MapSeriesVector;
  /** One entry for every group of the active group set, with or without a total, for the active series. */
  readonly groupAggregates: Map<string, MapViewerGroupAggregate>;
  /** The series-data caches of the same single series-data call, for the table. */
  readonly tableData: MapViewerTableData;
  /** Classified by group id when a group set is active, by SIRUTA otherwise. */
  readonly bins: MapViewerBins;
  readonly notesBySiruta: Map<string, MapViewerNote>;
  readonly warnings: readonly MapSeriesWarning[];
  /** The series the API gives no values for (`refusedSeriesIds`): unavailable, never „no data”. Absent: none. */
  readonly refusedSeriesIds?: ReadonlySet<string>;
  readonly status: 'loading' | 'ready' | 'unavailable' | 'error';
  /** The state the viewer shows, after the source's overrides. */
  readonly mapState: AdvancedMapAnalyticsUrlState;
  readonly mapViewType: MapViewType;
}

export function isActiveSeriesRefused(model: Pick<MapViewerModel, 'activeSeriesId' | 'refusedSeriesIds'>): boolean {
  return model.activeSeriesId !== undefined && (model.refusedSeriesIds?.has(model.activeSeriesId) ?? false);
}

/**
 * The set whose groups the colours are made by: the active set while the active series is one of its own (or none is
 * active). A series of no set is coloured per UAT, and the set's outlines stay drawn.
 */
export function colouringGroupWorkspace(
  workspace: MapGroupWorkspace | undefined,
  activeSeries: MapSupportedSeries | undefined,
): MapGroupWorkspace | undefined {
  if (!workspace || !activeSeries) return workspace;
  return isSeriesInGroupWorkspace(activeSeries, workspace.id) ? workspace : undefined;
}

/** The workspace the colours are made by, from a model (`colouringGroupWorkspace`). */
export function modelColouringGroupWorkspace(model: Pick<MapViewerModel, 'activeGroupWorkspace' | 'series' | 'activeSeriesId'>): MapGroupWorkspace | undefined {
  return colouringGroupWorkspace(model.activeGroupWorkspace, model.series.find((series) => series.id === model.activeSeriesId)?.definition);
}

/** The enabled series of the active group set's view, as the editor lists them: a series belongs to one set, or to none. */
export function selectViewSeries(
  series: readonly MapSupportedSeries[],
  activeGroupWorkspaceId: string | undefined,
): MapSupportedSeries[] {
  return series.filter((entry) => entry.enabled && isSeriesInGroupWorkspace(entry, activeGroupWorkspaceId));
}

/**
 * The series a reader may choose from (the settings' list, the `series` address key): the enabled series of the active
 * group set and those of no set. A series of no set is drawn per UAT under the set's outlines
 * (`colouringGroupWorkspace`). Another set's series is never offered: its values are another set's request.
 */
export function selectChoosableSeries(
  series: readonly MapSupportedSeries[],
  activeGroupWorkspaceId: string | undefined,
): MapSupportedSeries[] {
  return series.filter((entry) => entry.enabled && (isSeriesInGroupWorkspace(entry, activeGroupWorkspaceId) || isSeriesInGroupWorkspace(entry, undefined)));
}

/**
 * The requested series when the reader may choose it (`choosableSeries`, the view when left out), else the saved one,
 * else the view's first. The default (saved or first) is never a series outside the view (ME-40): with every series of
 * the active set off, no series is active unless the reader asks for one.
 */
export function resolveViewerActiveSeriesId(params: {
  viewSeries: readonly MapSupportedSeries[];
  choosableSeries?: readonly MapSupportedSeries[];
  savedActiveSeriesId: string | undefined;
  requestedSeriesId?: string;
}): string | undefined {
  const inView = (id: string | undefined) => id !== undefined && params.viewSeries.some((series) => series.id === id);
  const choosable = params.choosableSeries ?? params.viewSeries;
  const requested = params.requestedSeriesId;
  if (requested !== undefined && choosable.some((series) => series.id === requested)) return requested;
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

/**
 * A grouped series has its group values already, shown as the editor shows them; its members are counted from its
 * unfiltered source, as its value was made, and not at all when that source is not loaded.
 */
function groupedSeriesAggregate(
  inputs: GroupAggregateInputs,
  series: Extract<MapSupportedSeries, { type: 'map-grouped-value-series' }>,
  group: MapGroupWorkspace['groups'][number],
): MapViewerGroupAggregate {
  const sourceValues = inputs.unfilteredValuesBySeriesId.get(series.sourceSeriesId);
  const members = sourceValues
    ? aggregateGroupMembers({ memberCodes: group.memberSirutaCodes, values: sourceValues, aggregation: 'sum' })
    : undefined;
  const counts: Pick<MapViewerGroupAggregate, 'membersWithValue' | 'memberCount'> = members
    ? { membersWithValue: members.membersWithValue, memberCount: members.memberCount }
    : {};
  const value = readMapDecimal(inputs.unfilteredValuesBySeriesId.get(series.id)?.get(group.id));
  if (value !== undefined) {
    const partial = members !== undefined && members.membersWithValue < members.memberCount;
    return { ...counts, value, status: partial ? 'partial' : 'complete' };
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
}): Map<string, MapViewerGroupAggregate> {
  const aggregates = new Map<string, MapViewerGroupAggregate>();
  const series = params.activeSeries;
  if (!series) return aggregates;

  const domain = params.domainsBySeriesId.get(series.id);
  for (const group of params.workspace.groups) {
    if (domain?.type === 'group' && series.type === 'map-grouped-value-series' && domain.groupWorkspaceId === params.workspace.id) {
      aggregates.set(group.id, groupedSeriesAggregate(params, series, group));
      continue;
    }
    if (domain?.type === 'group') {
      // A calculation over grouped series has group values but no member values to count, so no counts, as in the
      // editor; another set's series has neither.
      const value = domain.groupWorkspaceId === params.workspace.id
        ? readMapDecimal(params.unfilteredValuesBySeriesId.get(series.id)?.get(group.id))
        : undefined;
      aggregates.set(group.id, { value, status: value === undefined ? 'empty' : 'complete' });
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
 * Marks `filtered` every group the editor leaves blank under the saved value filters, keeping its value and counts.
 * The editor's own rule decides: its render units, built from the filtered values with the same unit, give such a
 * group no value.
 */
export function hideFilteredGroups(params: {
  readonly aggregates: Map<string, MapViewerGroupAggregate>;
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
      ? { ...aggregate, filtered: true }
      : aggregate);
  }
  return visible;
}
