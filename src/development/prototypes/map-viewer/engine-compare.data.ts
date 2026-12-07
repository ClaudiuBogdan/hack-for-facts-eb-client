import { useCallback, useMemo } from 'react'
import { produce } from 'immer'
import { t } from '@lingui/core/macro'
import { resolveSeriesDisplayUnit } from '@/components/maps/advanced-map-analytics/advanced-map-analytics-series-utils'
import { useGroupWorkspaceBoundaryGeoJsonData } from '@/features/advanced-map-analytics/components/map-analytics-group-boundary-hooks'
import {
  buildPublicHeatmapData,
  buildPublicMapFeatureStyle,
  buildPublicMapTooltipContent,
  selectUatFeatures,
} from '@/features/advanced-map-analytics/components/map-analytics-public-view-helpers'
import { buildActiveMapRenderUnitContext, buildManualGroupDisplayValuesBySeriesId } from '@/features/advanced-map-analytics/components/map-analytics-render-units'
import { usePublicMapRuntimeState } from '@/features/advanced-map-analytics/hooks/use-public-map-runtime-state'
import { adaptMapBoundaryData } from '@/features/advanced-map-analytics/map-boundary-data'
import { useGeoJsonData } from '@/hooks/useGeoJson'
import { useAdvancedMapAnalyticsBins } from '@/hooks/useAdvancedMapAnalyticsBins'
import { useAdvancedMapAnalyticsSeriesData } from '@/hooks/useAdvancedMapAnalyticsSeriesData'
import { getMapDecimalRange } from '@/lib/map-series/decimal'
import { buildGroupMetadataById, buildGroupingValuesBySiruta } from '@/lib/map-series/grouping'
import { useUserCurrency } from '@/lib/hooks/useUserCurrency'
import { useUserInflationAdjusted } from '@/lib/hooks/useUserInflationAdjusted'
import type { AdvancedMapAnalyticsUrlState, MapSupportedSeries } from '@/schemas/advanced-map-analytics'

/** The published TEST map both variants draw. */
export const ENGINE_COMPARE_PUBLIC_ID = '73dyMJXG1FLg'

/**
 * The public view's map wiring (`map-analytics-public-view.tsx`), cut to what
 * the map is fed: the active series' values and bins, the fill style, the
 * tooltip, the UAT geometry, the county borders and the active group set's
 * outlines. No sidebar, table, analytics or details panel. Both variants read
 * this one hook, so they differ only in the engine.
 */
export function useEngineCompareData() {
  const [userCurrency] = useUserCurrency()
  const [userInflationAdjusted] = useUserInflationAdjusted()
  const { publicMapQuery, mapState, setMapState, isRuntimeStateReady, bundledGroupedSeriesData, bundledRemoteBaseSeriesHash } = usePublicMapRuntimeState({
    publicId: ENGINE_COMPARE_PUBLIC_ID,
  })

  const updateMapStateDraft = useCallback(
    (updater: (draft: AdvancedMapAnalyticsUrlState) => void) => {
      setMapState((previousState) => produce(previousState, updater))
    },
    [setMapState],
  )
  const setRoadsEnabled = useCallback(
    (enabled: boolean) =>
      updateMapStateDraft((draft) => {
        draft.mapLayers.roads = enabled
      }),
    [updateMapStateDraft],
  )
  const setPopulationGridEnabled = useCallback(
    (enabled: boolean) =>
      updateMapStateDraft((draft) => {
        draft.mapLayers.populationGrid = enabled
      }),
    [updateMapStateDraft],
  )

  const enabledSeries = useMemo<MapSupportedSeries[]>(() => mapState.series.filter((series) => series.enabled), [mapState.series])
  const requestedActiveSeriesId = useMemo(() => {
    if (mapState.activeSeriesId && enabledSeries.some((series) => series.id === mapState.activeSeriesId)) return mapState.activeSeriesId
    return enabledSeries[0]?.id
  }, [enabledSeries, mapState.activeSeriesId])

  const seriesDataResult = useAdvancedMapAnalyticsSeriesData({
    series: mapState.series,
    granularity: mapState.mapViewType,
    groupWorkspaces: mapState.groupWorkspaces,
    activeGroupWorkspaceId: mapState.activeGroupWorkspaceId,
    activeSeriesId: requestedActiveSeriesId,
    defaultCurrency: userCurrency,
    defaultInflationAdjusted: userInflationAdjusted,
    valueFilterRules: mapState.valueFilters.rules,
    bundledGroupedSeriesData,
    bundledRemoteBaseSeriesHash,
    enabled: isRuntimeStateReady,
  })
  const {
    valuesBySeriesId,
    unfilteredValuesBySeriesId: rawUnfilteredValuesBySeriesId,
    mapValuesBySeriesId,
    domainsBySeriesId,
    unitsBySeriesId,
    groupValuesBySeriesId,
    activeValues,
    activeSeriesId: resolvedActiveSeriesId,
    warnings: seriesWarnings,
    isLoading: isSeriesLoading,
    error: seriesError,
  } = seriesDataResult
  const unfilteredValuesBySeriesId = rawUnfilteredValuesBySeriesId ?? valuesBySeriesId

  const activeSeries = useMemo(
    () => (resolvedActiveSeriesId ? enabledSeries.find((series) => series.id === resolvedActiveSeriesId) : undefined),
    [enabledSeries, resolvedActiveSeriesId],
  )
  const activeUnit = activeSeries ? resolveSeriesDisplayUnit(activeSeries, unitsBySeriesId) : undefined

  const activeMapRenderUnitContext = useMemo(
    () =>
      mapState.mapViewType === 'UAT'
        ? buildActiveMapRenderUnitContext({
            activeSeriesId: resolvedActiveSeriesId,
            activeSeries,
            activeSeriesUnit: activeUnit,
            activeGroupWorkspaceId: mapState.activeGroupWorkspaceId,
            groupWorkspaces: mapState.groupWorkspaces,
            valuesBySeriesId,
            mapValuesBySeriesId,
            unfilteredValuesBySeriesId,
            domainsBySeriesId,
            groupValuesBySeriesId,
          })
        : undefined,
    [
      mapState.mapViewType,
      activeSeries,
      activeUnit,
      domainsBySeriesId,
      groupValuesBySeriesId,
      mapState.activeGroupWorkspaceId,
      mapState.groupWorkspaces,
      mapValuesBySeriesId,
      resolvedActiveSeriesId,
      unfilteredValuesBySeriesId,
      valuesBySeriesId,
    ],
  )

  const activeBinsValues = useMemo(() => {
    if (!activeMapRenderUnitContext) return activeValues
    return new Map([...activeMapRenderUnitContext.renderUnitsById.values()].map((renderUnit) => [renderUnit.id, renderUnit.value]))
  }, [activeMapRenderUnitContext, activeValues])

  const { activeBinsPreset, binsClassification, binsCanApply, activeNoDataConfig } = useAdvancedMapAnalyticsBins({
    mapState,
    updateState: updateMapStateDraft,
    activeSeries,
    activeSeriesId: resolvedActiveSeriesId,
    activeValues: activeBinsValues,
    seriesWarnings,
  })
  const isContinuousIntervalMode = activeBinsPreset?.config.intervalMode === 'continuous'

  const heatmapData = useMemo(
    () => buildPublicHeatmapData({ activeSeries, activeValues: activeMapRenderUnitContext ? activeBinsValues : activeValues, binsCanApply }),
    [activeBinsValues, activeMapRenderUnitContext, activeSeries, activeValues, binsCanApply],
  )
  const activeRenderUnits = useMemo(
    () => (activeMapRenderUnitContext ? [...activeMapRenderUnitContext.renderUnitsById.values()] : undefined),
    [activeMapRenderUnitContext],
  )
  const activeSeriesDisplayValues = activeMapRenderUnitContext?.valueBySirutaCode ?? activeValues

  const colorRange = useMemo(() => {
    if (heatmapData.length === 0) return { min: '0', max: '0' }
    const percentiles = activeBinsPreset?.config.continuousPercentiles
    const lowerPercentile = isContinuousIntervalMode ? (percentiles?.min ?? 5) : 5
    const upperPercentile = isContinuousIntervalMode ? (percentiles?.max ?? 95) : 95
    return getMapDecimalRange(activeBinsValues?.values() ?? [], lowerPercentile, upperPercentile)
  }, [activeBinsPreset?.config.continuousPercentiles, heatmapData, activeBinsValues, isContinuousIntervalMode])

  const getFeatureStyle = useMemo(
    () =>
      buildPublicMapFeatureStyle({
        binsCanApply,
        binsClassification,
        activeNoDataConfig,
        isContinuousIntervalMode,
        colorRange,
        values: activeBinsValues,
        gradient: activeBinsPreset?.config.gradient,
        renderUnitIdBySirutaCode: activeMapRenderUnitContext?.renderUnitIdBySirutaCode,
      }),
    [activeBinsPreset?.config.gradient, activeNoDataConfig, activeMapRenderUnitContext, binsCanApply, binsClassification, activeBinsValues, colorRange, isContinuousIntervalMode],
  )

  const groupValuesBySirutaCode = useMemo(() => buildGroupingValuesBySiruta({ groupWorkspaces: mapState.groupWorkspaces }), [mapState.groupWorkspaces])
  const groupMetadataById = useMemo(() => buildGroupMetadataById({ groupWorkspaces: mapState.groupWorkspaces }), [mapState.groupWorkspaces])
  const activeGroupWorkspaceId = useMemo(() => {
    const activeSeriesDomain = resolvedActiveSeriesId ? domainsBySeriesId.get(resolvedActiveSeriesId) : undefined
    return activeSeriesDomain?.type === 'group' ? activeSeriesDomain.groupWorkspaceId : mapState.activeGroupWorkspaceId
  }, [domainsBySeriesId, mapState.activeGroupWorkspaceId, resolvedActiveSeriesId])
  const activeGroupWorkspace = useMemo(
    () => (activeGroupWorkspaceId ? mapState.groupWorkspaces.find((workspace) => workspace.id === activeGroupWorkspaceId) : undefined),
    [activeGroupWorkspaceId, mapState.groupWorkspaces],
  )

  const manualGroupDisplayValuesBySeriesId = useMemo(
    () =>
      buildManualGroupDisplayValuesBySeriesId({
        activeGroupWorkspaceId,
        groupWorkspaces: mapState.groupWorkspaces,
        enabledSeries,
        valuesBySeriesId,
        mapValuesBySeriesId,
        domainsBySeriesId,
        unitsBySeriesId,
        groupValuesBySeriesId,
      }),
    [activeGroupWorkspaceId, domainsBySeriesId, enabledSeries, groupValuesBySeriesId, mapState.groupWorkspaces, mapValuesBySeriesId, unitsBySeriesId, valuesBySeriesId],
  )

  const getTooltipContent = useMemo(
    () =>
      buildPublicMapTooltipContent({
        enabledSeries,
        activeSeries,
        activeSeriesId: resolvedActiveSeriesId,
        valuesBySeriesId,
        displayValuesBySeriesId: manualGroupDisplayValuesBySeriesId,
        unitsBySeriesId,
        binsCanApply,
        binsClassification,
        activeNoDataConfig,
        domainsBySeriesId,
        groupValuesBySirutaCode,
        groupMetadataById,
        activeGroupWorkspaceId,
        renderUnitIdBySirutaCode: activeMapRenderUnitContext?.renderUnitIdBySirutaCode,
      }),
    [
      activeNoDataConfig,
      activeGroupWorkspaceId,
      activeMapRenderUnitContext,
      activeSeries,
      binsCanApply,
      binsClassification,
      domainsBySeriesId,
      enabledSeries,
      groupMetadataById,
      groupValuesBySirutaCode,
      manualGroupDisplayValuesBySeriesId,
      resolvedActiveSeriesId,
      unitsBySeriesId,
      valuesBySeriesId,
    ],
  )

  const { data: rawGeoJsonData, isLoading: isGeoJsonLoading, error: geoJsonError } = useGeoJsonData(mapState.mapViewType)
  const geoJsonData = useMemo(() => adaptMapBoundaryData(rawGeoJsonData, mapState.mapViewType), [rawGeoJsonData, mapState.mapViewType])
  const showCountyBoundaries = mapState.mapViewType === 'UAT' && mapState.mapLayers.countyBoundaries
  const { data: countyGeoJsonData } = useGeoJsonData('County', { enabled: showCountyBoundaries })
  const geoJsonFeatures = useMemo(() => selectUatFeatures(geoJsonData), [geoJsonData])

  const groupingBoundaryGeoJsonData = useGroupWorkspaceBoundaryGeoJsonData({
    enabled: mapState.mapViewType === 'UAT' && Boolean(activeGroupWorkspace),
    workspace: activeGroupWorkspace,
    geoJsonFeatures,
  })

  const error = publicMapQuery.error ?? seriesError ?? geoJsonError ?? null
  const isReady = isRuntimeStateReady && !isSeriesLoading && !isGeoJsonLoading && Boolean(geoJsonData)

  return {
    error: error ? error.message || t`The map could not be loaded.` : null,
    map:
      isReady && geoJsonData
        ? {
            mapViewType: mapState.mapViewType,
            geoJsonData,
            geoJsonFeatures,
            heatmapData,
            getFeatureStyle,
            getTooltipContent,
            noDataColor: activeNoDataConfig?.color ?? '#cccccc',
            countyBoundaryGeoJsonData: showCountyBoundaries ? (countyGeoJsonData ?? null) : null,
            groupingBoundaryGeoJsonData,
            showLabels: Boolean(activeSeries),
            activeSeriesDisplayValues,
            activeRenderUnits,
            activeUnit,
            showRoads: mapState.mapLayers.roads,
            showPopulationGrid: mapState.mapLayers.populationGrid,
            setRoadsEnabled,
            setPopulationGridEnabled,
          }
        : null,
  }
}

export type EngineCompareMapData = NonNullable<ReturnType<typeof useEngineCompareData>['map']>
