import { useEffect, useMemo, useState, type ComponentProps } from 'react';
import { Link } from '@tanstack/react-router';
import type {
  CommitmentsSeriesConfiguration,
  SeriesConfiguration,
  Series,
} from '@/schemas/charts';
import { hasCalculationCycle } from '@/lib/chart-calculation-utils';
import {
  GEOJSON_POPULATION_DATASET_KEYS,
  getGeoJsonDatasetLabel,
  type GeoJsonFilterOption,
  type GeoJsonDatasetKey,
  type MapGroupWorkspace,
  type MapSupportedSeries,
} from '@/schemas/advanced-map-analytics';
import { CalculationEditor } from '@/components/charts/components/series-config/CalculationEditor';
import type { BaseListProps, OptionItem } from '@/components/filters/base-filter/interfaces';
import { FilterListContainer } from '@/components/filters/base-filter/FilterListContainer';
import { ListContainerSimple } from '@/components/filters/base-filter/ListContainerSimple';
import { ListOption } from '@/components/filters/base-filter/ListOption';
import { NoResults } from '@/components/filters/base-filter/NoResults';
import {
  InsSeriesEditor,
  type InsSeriesEditorAdapter,
} from '@/components/charts/components/series-config/InsSeriesEditor';
import {
  SeriesFilter,
  type SeriesFilterAdapter,
} from '@/components/charts/components/series-config/SeriesFilter';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { largeModalClassName, modalHeaderClassName, modalContentClassName } from '@/components/ui/modal-sizes';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { BarChart3, Globe, MapPinned, Table2 } from 'lucide-react';
import { SERIES_TYPE_LABELS, resolveSeriesDisplayLabel } from './advanced-map-analytics-series-utils';
import { i18n } from '@lingui/core';
import { msg, t } from '@lingui/core/macro';
import {
  buildExecutionSeriesChartSearch,
  buildExecutionSeriesTableSearch,
} from './advanced-map-analytics-series-quick-links';
import { UploadedMapDatasetBrowser } from '@/features/advanced-map-analytics/components/uploaded-map-dataset-browser';
import {
  getUploadedMapDatasetReference,
  type UploadedMapDatasetReference,
} from '@/features/advanced-map-analytics/uploaded-map-dataset';
import type { AdvancedMapDatasetDetail } from '@/features/advanced-map-datasets/api/schemas';
import { useBufferedCommittedValue } from '@/lib/hooks/useBufferedCommittedValue';
import { defaultYearRange } from '@/schemas/chart-defaults';

const GEOJSON_DATASET_DEFAULT_LABEL = msg`GeoJSON dataset`;
const COUNTY_FILTER_PREFIX_LABEL = msg`County`;
const REGION_FILTER_PREFIX_LABEL = msg`Region`;
const NO_FILTER_SELECTION_LABEL = msg`none`;
const GROUPED_SERIES_EMPTY_SELECT_VALUE = '__none__';

interface AdvancedMapAnalyticsSeriesEditorModalProps {
  granularity?: 'UAT' | 'County';
  open: boolean;
  mode: 'add' | 'edit';
  series?: MapSupportedSeries;
  allSeries: MapSupportedSeries[];
  groupWorkspaces?: MapGroupWorkspace[];
  geoJsonCountyOptions?: GeoJsonFilterOption[];
  geoJsonRegionOptions?: GeoJsonFilterOption[];
  onOpenChange: (open: boolean) => void;
  onUpdateSeries: (seriesId: string, updater: (draft: MapSupportedSeries) => void) => void;
  onChangeSeriesType: (seriesId: string, type: MapSupportedSeries['type']) => void;
  onAssignUploadedDatasetSeries: (
    seriesId: string,
    selection: UploadedMapDatasetReference,
    dataset: AdvancedMapDatasetDetail,
  ) => void;
}

export function AdvancedMapAnalyticsSeriesEditorModal({
  granularity = 'UAT',
  open,
  mode,
  series,
  allSeries,
  groupWorkspaces = [],
  geoJsonCountyOptions = [],
  geoJsonRegionOptions = [],
  onOpenChange,
  onUpdateSeries,
  onChangeSeriesType,
  onAssignUploadedDatasetSeries,
}: Readonly<AdvancedMapAnalyticsSeriesEditorModalProps>) {
  const [pendingSeriesType, setPendingSeriesType] = useState<MapSupportedSeries['type'] | null>(null);
  const isExecutionSeries = series?.type === 'line-items-aggregated-yearly';
  const executionSeries = isExecutionSeries ? series : undefined;
  const tableSearch = useMemo(
    () => (executionSeries ? buildExecutionSeriesTableSearch(executionSeries) : undefined),
    [executionSeries]
  );
  const chartSearch = useMemo(
    () => (executionSeries ? buildExecutionSeriesChartSearch(executionSeries) : undefined),
    [executionSeries]
  );

  useEffect(() => {
    if (!open) {
      setPendingSeriesType(null);
      return;
    }

    if (series?.type === 'uploaded-map-dataset') {
      setPendingSeriesType(null);
    }
  }, [open, series?.type]);

  if (!series) {
    return null;
  }

  const displayedSeriesType = pendingSeriesType ?? series.type;
  const isUploadedDatasetMode = displayedSeriesType === 'uploaded-map-dataset';

  const title = mode === 'add' ? t`Add Data Series` : t`Edit Data Series`;
  const description =
    isUploadedDatasetMode
      ? mode === 'add'
        ? t`Configure a new series. Label and unit changes apply immediately, while the uploaded dataset changes only after you use the selected dataset.`
        : t`Update the selected series. Label and unit changes apply immediately, while the uploaded dataset changes only after you use the selected dataset.`
      : mode === 'add'
        ? t`Configure a new series. Changes apply immediately while this modal is open.`
        : t`Update the selected series configuration. Changes apply immediately while this modal is open.`;
  const configurationTitle =
    displayedSeriesType === 'aggregated-series-calculation'
      ? t`Calculation`
      : displayedSeriesType === 'ins-series'
        ? t`INS Settings`
        : displayedSeriesType === 'geojson-dataset-series'
          ? t`Population`
          : displayedSeriesType === 'uploaded-map-dataset'
            ? t`Uploaded datasets`
            : t`Filters`;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className={`${largeModalClassName} max-w-5xl`}>
        <div className={modalHeaderClassName}>
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <DialogTitle>{title}</DialogTitle>
              <DialogDescription className="mt-1.5">{description}</DialogDescription>
            </div>
            {tableSearch && chartSearch && displayedSeriesType === series.type ? (
              <div className="flex items-center gap-1 shrink-0 mr-8">
                <Button asChild size="icon" variant="ghost" className="h-8 w-8 text-muted-foreground hover:text-foreground">
                  <Link
                    data-testid="advanced-map-analytics-open-table-link"
                    to="/public-institutions"
                    search={tableSearch}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={t`Open Table`}
                  >
                    <Table2 className="h-4 w-4" />
                  </Link>
                </Button>
                <Button asChild size="icon" variant="ghost" className="h-8 w-8 text-muted-foreground hover:text-foreground">
                  <Link
                    data-testid="advanced-map-analytics-open-chart-link"
                    to="/charts/$chartId"
                    params={{ chartId: chartSearch.chart.id }}
                    search={chartSearch}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={t`Open Chart`}
                  >
                    <BarChart3 className="h-4 w-4" />
                  </Link>
                </Button>
              </div>
            ) : null}
          </div>
        </div>

        <div className={modalContentClassName}>
          {/* Top inputs */}
          <div className="space-y-4">
            <FormField label={t`Label`} htmlFor="advanced-map-analytics-series-label">
              <BufferedTextInput
                id="advanced-map-analytics-series-label"
                name="advanced-map-analytics-series-label"
                value={series.label}
                onCommit={(nextValue) => {
                  onUpdateSeries(series.id, (draft) => {
                    draft.label = nextValue;
                  });
                }}
                placeholder={t`Series label…`}
                autoComplete="off"
              />
            </FormField>

            <FormField label={t`Unit override`} htmlFor="advanced-map-analytics-series-unit">
              <BufferedTextInput
                id="advanced-map-analytics-series-unit"
                name="advanced-map-analytics-series-unit"
                value={series.unit ?? ''}
                onCommit={(nextValue) => {
                  onUpdateSeries(series.id, (draft) => {
                    draft.unit = nextValue;
                  });
                }}
                placeholder={t`Optional unit override…`}
                autoComplete="off"
              />
            </FormField>

            <FormField label={t`Series type`} htmlFor="advanced-map-analytics-series-type">
              <Select
                value={displayedSeriesType}
                onValueChange={(value) => {
                  const nextType = value as MapSupportedSeries['type'];
                  if (nextType === 'uploaded-map-dataset' && series.type !== 'uploaded-map-dataset') {
                    setPendingSeriesType('uploaded-map-dataset');
                    return;
                  }

                  setPendingSeriesType(null);
                  onChangeSeriesType(series.id, nextType);
                }}
              >
                <SelectTrigger id="advanced-map-analytics-series-type">
                  <SelectValue placeholder={t`Select series type`} />
                </SelectTrigger>
                <SelectContent>
                  {(Object.keys(SERIES_TYPE_LABELS) as Array<MapSupportedSeries['type']>).map(
                    (seriesType) => (
                      <SelectItem key={seriesType} value={seriesType}>
                        {SERIES_TYPE_LABELS[seriesType]}
                      </SelectItem>
                    )
                  )}
                </SelectContent>
              </Select>
            </FormField>
          </div>

          {/* Filters section */}
          <div className="space-y-3">
            <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider border-b border-border pb-2">{configurationTitle}</p>
            <SeriesConfigEditor
              granularity={granularity}
              series={series}
              displayedSeriesType={displayedSeriesType}
              open={open}
              allSeries={allSeries}
              groupWorkspaces={groupWorkspaces}
              geoJsonCountyOptions={geoJsonCountyOptions}
              geoJsonRegionOptions={geoJsonRegionOptions}
              onUpdateSeries={onUpdateSeries}
              onAssignUploadedDatasetSeries={(selection, dataset) => {
                onAssignUploadedDatasetSeries(series.id, selection, dataset);
                setPendingSeriesType(null);
              }}
            />
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

interface BufferedTextInputProps extends Omit<ComponentProps<typeof Input>, 'value' | 'onChange'> {
  readonly value: string;
  readonly onCommit: (nextValue: string) => void;
}

function BufferedTextInput({
  value,
  onCommit,
  onBlur,
  ...props
}: Readonly<BufferedTextInputProps>) {
  const bufferedValue = useBufferedCommittedValue({
    value,
    onCommit,
  });

  return (
    <Input
      {...props}
      value={bufferedValue.value}
      onChange={(event) => bufferedValue.setValue(event.currentTarget.value)}
      onBlur={(event) => {
        bufferedValue.commit();
        onBlur?.(event);
      }}
    />
  );
}

interface SeriesConfigEditorProps {
  granularity: 'UAT' | 'County';
  open: boolean;
  series: MapSupportedSeries;
  displayedSeriesType: MapSupportedSeries['type'];
  allSeries: MapSupportedSeries[];
  groupWorkspaces: MapGroupWorkspace[];
  geoJsonCountyOptions: GeoJsonFilterOption[];
  geoJsonRegionOptions: GeoJsonFilterOption[];
  onUpdateSeries: (seriesId: string, updater: (draft: MapSupportedSeries) => void) => void;
  onAssignUploadedDatasetSeries: (
    selection: UploadedMapDatasetReference,
    dataset: AdvancedMapDatasetDetail,
  ) => void;
}

function SeriesConfigEditor({
  granularity,
  open,
  series,
  displayedSeriesType,
  allSeries,
  groupWorkspaces,
  geoJsonCountyOptions,
  geoJsonRegionOptions,
  onUpdateSeries,
  onAssignUploadedDatasetSeries,
}: Readonly<SeriesConfigEditorProps>) {
  if (displayedSeriesType === 'uploaded-map-dataset') {
    return (
      <UploadedDatasetSeriesEditor
        key={series.id}
        open={open}
        currentSelection={
          series.type === 'uploaded-map-dataset'
            ? getUploadedMapDatasetReference(series)
            : null
        }
        onAssignUploadedDatasetSeries={onAssignUploadedDatasetSeries}
      />
    );
  }

  if (series.type === 'line-items-aggregated-yearly' || series.type === 'commitments-analytics') {
    const adapter: SeriesFilterAdapter = {
      series,
      withoutGrowth: true,
      applyChanges: (mutator) => {
        onUpdateSeries(series.id, (draft) => {
          if (draft.type !== 'line-items-aggregated-yearly' && draft.type !== 'commitments-analytics') {
            return;
          }

          mutator(draft as SeriesConfiguration | CommitmentsSeriesConfiguration);
        });
      },
    };

    return <SeriesFilter adapter={adapter} />;
  }

  if (series.type === 'aggregated-series-calculation') {
    const calculationCompatibleSeries = allSeries as unknown as Series[];

    return (
      <CalculationEditor
        calculation={series.calculation}
        onChange={(nextCalculation) => {
          onUpdateSeries(series.id, (draft) => {
            if (draft.type !== 'aggregated-series-calculation') {
              return;
            }
            draft.calculation = nextCalculation;
          });
        }}
        allSeries={calculationCompatibleSeries}
        currentSeriesId={series.id}
        validateCalculation={(nextCalculation) => {
          if (hasCalculationCycle(series.id, nextCalculation, calculationCompatibleSeries)) {
            return t`This change would create a circular dependency.`;
          }
          return null;
        }}
      />
    );
  }

  if (series.type === 'map-grouped-value-series') {
    return (
      <GroupedValueSeriesEditor
        series={series}
        allSeries={allSeries}
        groupWorkspaces={groupWorkspaces}
        onUpdateSeries={onUpdateSeries}
      />
    );
  }

  if (series.type === 'geojson-dataset-series') {
    return (
      <GeoJsonDatasetSeriesEditor
        series={series}
        countyOptions={geoJsonCountyOptions}
        regionOptions={geoJsonRegionOptions}
        onUpdateSeries={onUpdateSeries}
      />
    );
  }

  if (series.type !== 'ins-series') {
    return null;
  }

  const adapter: InsSeriesEditorAdapter = {
    territorySelectionMode: 'canonical',
    mapPeriodSelection: true,
    series,
    datasetFilter: {
      ...(granularity === 'UAT' ? { hasUatData: true } : {}),
      hasSiruta: true,
    },
    allowedTerritoryLevels: granularity === 'County' ? ['NUTS3'] : ['LAU'],
    autoSelectTerritoryDefaults: false,
    autoReapplyTerritoryOnEmpty: false,
    applyPatch: (patch) => {
      onUpdateSeries(series.id, (draft) => {
        if (draft.type !== 'ins-series') {
          return;
        }

        Object.assign(draft, patch);
      });
    },
  };

  return <InsSeriesEditor adapter={adapter} />;
}

interface GroupedValueSeriesEditorProps {
  series: Extract<MapSupportedSeries, { type: 'map-grouped-value-series' }>;
  allSeries: MapSupportedSeries[];
  groupWorkspaces: MapGroupWorkspace[];
  onUpdateSeries: (seriesId: string, updater: (draft: MapSupportedSeries) => void) => void;
}

function GroupedValueSeriesEditor({
  series,
  allSeries,
  groupWorkspaces,
  onUpdateSeries,
}: Readonly<GroupedValueSeriesEditorProps>) {
  const sourceSeriesOptions = allSeries.filter(
    (candidate) =>
      candidate.id !== series.id &&
      candidate.type !== 'map-grouped-value-series'
  );
  const selectedSourceSeries = sourceSeriesOptions.find(
    (candidate) => candidate.id === series.sourceSeriesId
  );
  const selectedGroupWorkspace = groupWorkspaces.find((workspace) => workspace.id === series.groupWorkspaceId);

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        {t`Aggregate an existing UAT-level series into the selected group workspace.`}
      </p>

      {sourceSeriesOptions.length === 0 ? (
        <GroupedSeriesEditorNotice>
          {t`Create a source series before configuring a grouped series.`}
        </GroupedSeriesEditorNotice>
      ) : !series.sourceSeriesId ? (
        <GroupedSeriesEditorNotice>
          {t`Select the UAT-level source series to aggregate.`}
        </GroupedSeriesEditorNotice>
      ) : selectedSourceSeries?.type === 'aggregated-series-calculation' ? (
        <GroupedSeriesEditorNotice>
          {t`Calculation sources are supported only when their result is still UAT-level.`}
        </GroupedSeriesEditorNotice>
      ) : null}

      {groupWorkspaces.length === 0 ? (
        <GroupedSeriesEditorNotice>
          {t`Create a group workspace before configuring a grouped series.`}
        </GroupedSeriesEditorNotice>
      ) : !series.groupWorkspaceId ? (
        <GroupedSeriesEditorNotice>
          {t`Select the group workspace that should receive the aggregated values.`}
        </GroupedSeriesEditorNotice>
      ) : selectedGroupWorkspace && selectedGroupWorkspace.groups.length === 0 ? (
        <GroupedSeriesEditorNotice>
          {t`The selected group workspace does not contain any groups yet.`}
        </GroupedSeriesEditorNotice>
      ) : null}

      <FormField label={t`Source series`} htmlFor="advanced-map-analytics-grouped-source-series">
        <Select
          value={series.sourceSeriesId || GROUPED_SERIES_EMPTY_SELECT_VALUE}
          onValueChange={(nextSourceSeriesId) => {
            onUpdateSeries(series.id, (draft) => {
              if (draft.type !== 'map-grouped-value-series') {
                return;
              }
              draft.sourceSeriesId =
                nextSourceSeriesId === GROUPED_SERIES_EMPTY_SELECT_VALUE ? '' : nextSourceSeriesId;
            });
          }}
        >
          <SelectTrigger id="advanced-map-analytics-grouped-source-series">
            <SelectValue placeholder={t`Select source series`} />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={GROUPED_SERIES_EMPTY_SELECT_VALUE}>
              {t`No source series`}
            </SelectItem>
            {sourceSeriesOptions.map((candidate) => (
              <SelectItem key={candidate.id} value={candidate.id}>
                {resolveSeriesDisplayLabel(candidate)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </FormField>

      <FormField label={t`Group workspace`} htmlFor="advanced-map-analytics-grouped-grouping">
        <Select
          value={series.groupWorkspaceId || GROUPED_SERIES_EMPTY_SELECT_VALUE}
          onValueChange={(nextGroupingId) => {
            onUpdateSeries(series.id, (draft) => {
              if (draft.type !== 'map-grouped-value-series') {
                return;
              }
              draft.groupWorkspaceId =
                nextGroupingId === GROUPED_SERIES_EMPTY_SELECT_VALUE ? '' : nextGroupingId;
            });
          }}
        >
          <SelectTrigger id="advanced-map-analytics-grouped-grouping">
            <SelectValue placeholder={t`Select group workspace`} />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={GROUPED_SERIES_EMPTY_SELECT_VALUE}>
              {t`No group workspace`}
            </SelectItem>
            {groupWorkspaces.map((grouping) => (
              <SelectItem key={grouping.id} value={grouping.id}>
                {grouping.label || grouping.key || grouping.id}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </FormField>

      <FormField label={t`Aggregation`} htmlFor="advanced-map-analytics-grouped-aggregation">
        <Select
          value={series.aggregation}
          onValueChange={(nextAggregation) => {
            onUpdateSeries(series.id, (draft) => {
              if (draft.type !== 'map-grouped-value-series') {
                return;
              }
              draft.aggregation = nextAggregation === 'first' ? 'first' : 'sum';
            });
          }}
        >
          <SelectTrigger id="advanced-map-analytics-grouped-aggregation">
            <SelectValue placeholder={t`Select aggregation`} />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="sum">{t`Sum group members`}</SelectItem>
            <SelectItem value="first">{t`Use first group member`}</SelectItem>
          </SelectContent>
        </Select>
      </FormField>
    </div>
  );
}

function GroupedSeriesEditorNotice({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <div className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
      {children}
    </div>
  );
}

function UploadedDatasetSeriesEditor({
  open,
  currentSelection,
  onAssignUploadedDatasetSeries,
}: Readonly<{
  open: boolean;
  currentSelection: UploadedMapDatasetReference | null;
  onAssignUploadedDatasetSeries: (
    selection: UploadedMapDatasetReference,
    dataset: AdvancedMapDatasetDetail,
  ) => void;
}>) {
  return (
    <UploadedMapDatasetBrowser
      open={open}
      currentSelection={currentSelection}
      onApply={onAssignUploadedDatasetSeries}
    />
  );
}

function GeoJsonDatasetSeriesEditor({
  series,
  countyOptions,
  regionOptions,
  onUpdateSeries,
}: Readonly<{
  series: Extract<MapSupportedSeries, { type: 'geojson-dataset-series' }>;
  countyOptions: GeoJsonFilterOption[];
  regionOptions: GeoJsonFilterOption[];
  onUpdateSeries: (seriesId: string, updater: (draft: MapSupportedSeries) => void) => void;
}>) {
  const selectedPopulationKey = series.datasetKey;
  const countyListOptions = useMemo<OptionItem<number>[]>(
    () => countyOptions.map((option) => ({ id: option.id, label: `${option.name} (${option.id})` })),
    [countyOptions]
  );
  const regionListOptions = useMemo<OptionItem<number>[]>(
    () => regionOptions.map((option) => ({ id: option.id, label: `${option.name} (${option.id})` })),
    [regionOptions]
  );

  const countyOptionsById = useMemo(
    () => new Map(countyOptions.map((option) => [option.id, option.name])),
    [countyOptions]
  );
  const regionOptionsById = useMemo(
    () => new Map(regionOptions.map((option) => [option.id, option.name])),
    [regionOptions]
  );

  const selectedCountyOptions = useMemo<OptionItem<number>[]>(
    () =>
      series.countyFilterIds.map((id) => ({
        id,
        label: countyOptionsById.get(id) ? `${countyOptionsById.get(id)} (${id})` : String(id),
      })),
    [countyOptionsById, series.countyFilterIds]
  );
  const selectedRegionOptions = useMemo<OptionItem<number>[]>(
    () =>
      series.regionFilterIds.map((id) => ({
        id,
        label: regionOptionsById.get(id) ? `${regionOptionsById.get(id)} (${id})` : String(id),
      })),
    [regionOptionsById, series.regionFilterIds]
  );

  const CountyFilterList = useMemo(
    () => createStaticGeoJsonFilterList(countyListOptions, t`County Filters`, t`No counties available.`),
    [countyListOptions]
  );
  const RegionFilterList = useMemo(
    () => createStaticGeoJsonFilterList(regionListOptions, t`Region Filters`, t`No regions available.`),
    [regionListOptions]
  );

  const setSelectedCountyOptions: React.Dispatch<React.SetStateAction<OptionItem<string | number>[]>> =
    (action) => {
      const nextSelectedOptions = typeof action === 'function'
        ? action(selectedCountyOptions)
        : action;
      const nextCountyFilterIds = normalizeSelectedFilterIds(nextSelectedOptions);

      onUpdateSeries(series.id, (draft) => {
        if (draft.type !== 'geojson-dataset-series') {
          return;
        }

        const shouldAutoLabel = shouldAutoUpdateGeoJsonLabel(
          draft.label,
          draft.datasetKey
        );
        draft.countyFilterIds = nextCountyFilterIds;

        if (shouldAutoLabel) {
          draft.label = buildFilterSelectionLabel('County', nextCountyFilterIds, countyOptions);
        }
      });

      return nextSelectedOptions;
    };

  const setSelectedRegionOptions: React.Dispatch<React.SetStateAction<OptionItem<string | number>[]>> =
    (action) => {
      const nextSelectedOptions = typeof action === 'function'
        ? action(selectedRegionOptions)
        : action;
      const nextRegionFilterIds = normalizeSelectedFilterIds(nextSelectedOptions);

      onUpdateSeries(series.id, (draft) => {
        if (draft.type !== 'geojson-dataset-series') {
          return;
        }

        const shouldAutoLabel = shouldAutoUpdateGeoJsonLabel(
          draft.label,
          draft.datasetKey
        );
        draft.regionFilterIds = nextRegionFilterIds;

        if (shouldAutoLabel) {
          draft.label = buildFilterSelectionLabel('Region', nextRegionFilterIds, regionOptions);
        }
      });

      return nextSelectedOptions;
    };

  return (
    <div className="space-y-5">
      <p className="text-sm text-muted-foreground">
        {t`Values are always population. County and region selections filter the included UATs.`}
      </p>
      <div className="rounded-lg bg-muted/30 p-4">
        <div className="flex items-center justify-between gap-3 mb-4">
          <h4 className="text-sm font-semibold">{t`Population`}</h4>
          <span className="text-xs text-muted-foreground">{t`Value source`}</span>
        </div>
        <FormField label={t`Population field`} htmlFor="advanced-map-analytics-geojson-population-key" className="md:max-w-md">
          <Select
            value={selectedPopulationKey}
            onValueChange={(nextDatasetKey) => {
              onUpdateSeries(series.id, (draft) => {
                if (draft.type !== 'geojson-dataset-series') {
                  return;
                }

                const shouldAutoLabel = shouldAutoUpdateGeoJsonLabel(draft.label, draft.datasetKey);
                draft.datasetKey = nextDatasetKey as GeoJsonDatasetKey;
                if (draft.datasetKey === 'annualPopulation') draft.year ??= defaultYearRange.end;

                if (shouldAutoLabel) {
                  draft.label = getGeoJsonDatasetLabel(draft.datasetKey);
                }
              });
            }}
          >
            <SelectTrigger id="advanced-map-analytics-geojson-population-key">
              <SelectValue placeholder={t`Select population field`} />
            </SelectTrigger>
            <SelectContent>
              {GEOJSON_POPULATION_DATASET_KEYS.map((populationKey) => (
                <SelectItem key={populationKey} value={populationKey}>
                  {populationKey === 'annualPopulation' ? t`Annual INS population` : getGeoJsonDatasetLabel(populationKey)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </FormField>
        {series.datasetKey === 'annualPopulation' && <FormField label={t`Population year`} htmlFor="map-population-year" className="mt-4 md:max-w-md">
          <Input id="map-population-year" type="number" min={1} max={9999} value={series.year ?? ''}
            onChange={event => {
              const year = Number(event.target.value);
              if (!Number.isInteger(year) || year < 1 || year > 9999) return;
              onUpdateSeries(series.id, draft => { if (draft.type === 'geojson-dataset-series') draft.year = year; });
            }} />
          <p className="mt-2 text-xs text-muted-foreground">{t`Uses the same annual INS population as budget per-capita calculations. Earlier observations may be carried forward; coverage details appear with the map.`}</p>
        </FormField>}
      </div>

      <div className="rounded-lg border">
        <FilterListContainer
          listComponent={CountyFilterList}
          selected={selectedCountyOptions}
          setSelected={setSelectedCountyOptions}
          title={t`County Filters`}
          icon={<MapPinned className="h-4 w-4" />}
        />
        <FilterListContainer
          listComponent={RegionFilterList}
          selected={selectedRegionOptions}
          setSelected={setSelectedRegionOptions}
          title={t`Region Filters`}
          icon={<Globe className="h-4 w-4" />}
        />
      </div>

      <p className="text-xs text-muted-foreground">
        {t`County and region filters can both be selected and are combined using AND logic.`}
      </p>
    </div>
  );
}

function normalizeSelectedFilterIds(values: Array<OptionItem<string | number>>): number[] {
  return [...new Set(values
    .map((value) => Number(value.id))
    .filter((value) => Number.isFinite(value))
  )].sort((left, right) => left - right);
}

function createStaticGeoJsonFilterList(
  options: OptionItem<number>[],
  name: string,
  emptyMessage: string
) {
  function StaticGeoJsonFilterList({
    selectedOptions,
    toggleSelect,
  }: Readonly<BaseListProps>) {
    const optionHeight = 46;

    if (options.length === 0) {
      return <NoResults message={emptyMessage} className="border rounded-md min-h-[10rem]" />;
    }

    return (
      <ListContainerSimple
        height={options.length * optionHeight}
        className="min-h-[10rem]"
        ariaLabel={name}
      >
        {options.map((option, index) => (
          <ListOption
            key={option.id}
            uniqueIdPart={`geojson-filter-${option.id}`}
            onClick={() => toggleSelect(option)}
            label={option.label}
            selected={selectedOptions.some((selectedOption) => selectedOption.id === option.id)}
            optionHeight={optionHeight}
            optionStart={index * optionHeight}
          />
        ))}
      </ListContainerSimple>
    );
  }

  StaticGeoJsonFilterList.displayName = 'StaticGeoJsonFilterList';
  return StaticGeoJsonFilterList;
}

function shouldAutoUpdateGeoJsonLabel(
  currentLabel: string,
  previousDatasetKey: GeoJsonDatasetKey
): boolean {
  const trimmedLabel = currentLabel.trim();
  if (trimmedLabel.length === 0) {
    return true;
  }

  const translatedGeoJsonDatasetLabel = i18n._(GEOJSON_DATASET_DEFAULT_LABEL);
  const translatedCountyPrefix = i18n._(COUNTY_FILTER_PREFIX_LABEL);
  const translatedRegionPrefix = i18n._(REGION_FILTER_PREFIX_LABEL);

  return (
    trimmedLabel === 'GeoJSON dataset' ||
    trimmedLabel === translatedGeoJsonDatasetLabel ||
    trimmedLabel === getGeoJsonDatasetLabel(previousDatasetKey) ||
    trimmedLabel.startsWith('County:') ||
    trimmedLabel.startsWith(`${translatedCountyPrefix}:`) ||
    trimmedLabel.startsWith('Region:') ||
    trimmedLabel.startsWith(`${translatedRegionPrefix}:`)
  );
}

function buildFilterSelectionLabel(
  prefix: 'County' | 'Region',
  selectedIds: number[],
  options: GeoJsonFilterOption[]
): string {
  const translatedPrefix = prefix === 'County'
    ? i18n._(COUNTY_FILTER_PREFIX_LABEL)
    : i18n._(REGION_FILTER_PREFIX_LABEL);
  const translatedNoSelectionLabel = i18n._(NO_FILTER_SELECTION_LABEL);

  if (selectedIds.length === 0) {
    return `${translatedPrefix}: ${translatedNoSelectionLabel}`;
  }

  if (selectedIds.length === 1) {
    const option = options.find((entry) => entry.id === selectedIds[0]);
    return option
      ? `${translatedPrefix}: ${option.name}`
      : `${translatedPrefix}: ${selectedIds[0]}`;
  }

  return `${translatedPrefix}: ${selectedIds.length} ${t`selected`}`;
}
