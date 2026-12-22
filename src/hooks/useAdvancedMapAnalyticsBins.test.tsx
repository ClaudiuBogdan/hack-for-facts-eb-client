import { act, fireEvent, render, renderHook, screen } from '@testing-library/react';
import { produce } from 'immer';
import { useCallback, useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { AdvancedMapAnalyticsBinsModal } from '@/components/maps/advanced-map-analytics/advanced-map-analytics-bins-modal';
import { useAdvancedMapAnalyticsBins } from '@/hooks/useAdvancedMapAnalyticsBins';
import { validateBinsConfig } from '@/lib/map-bins/bins';
import {
  AdvancedMapAnalyticsBinSchema,
  createDefaultAdvancedMapAnalyticsBinsPreset,
  createDefaultAdvancedMapAnalyticsSeries,
  AdvancedMapAnalyticsUrlStateSchema,
  type AdvancedMapAnalyticsUrlState,
} from '@/schemas/advanced-map-analytics';

type ActiveValues = Map<string, string | number | undefined>;

const ACTIVE_VALUES: ActiveValues = new Map<string, string | number | undefined>([
  ['1017', 12],
  ['1026', 48],
  ['1035', 95],
  ['1044', undefined],
]);

function useStatefulBins(initialState: AdvancedMapAnalyticsUrlState, activeValues: ActiveValues | undefined) {
  const series = initialState.series[0];
  const [mapState, setMapState] = useState(initialState);
  const updateState = useCallback((updater: (draft: AdvancedMapAnalyticsUrlState) => void) => {
    setMapState((previousState) => produce(previousState, updater));
  }, []);
  const bins = useAdvancedMapAnalyticsBins({
    mapState,
    updateState,
    activeSeries: series,
    activeSeriesId: series?.id,
    activeValues,
    seriesWarnings: [],
  });
  return { mapState, bins };
}

function BinsEditorHarness({
  initialState,
  activeValues,
}: Readonly<{ initialState: AdvancedMapAnalyticsUrlState; activeValues: ActiveValues }>) {
  const { mapState, bins } = useStatefulBins(initialState, activeValues);
  return (
    <>
      <button type="button" onClick={bins.addBinsPreset}>
        Add new preset
      </button>
      <output data-testid="preset-class-counts">
        {mapState.binsPresets.map((preset) => preset.config.bins.length).join(',')}
      </output>
      <AdvancedMapAnalyticsBinsModal
        open={bins.binsEditorState != null && bins.modalBinsPreset != null}
        preset={bins.modalBinsPreset}
        isNewPreset={bins.binsEditorState?.mode === 'add'}
        activeSeriesLabel="Execution analytics"
        activeSeriesValues={activeValues}
        onOpenChange={(open) => {
          if (!open) {
            bins.closeBinsEditor();
          }
        }}
        onApplyPreset={bins.applyBinsPreset}
      />
    </>
  );
}

function createExistingPreset() {
  const preset = createDefaultAdvancedMapAnalyticsBinsPreset('Existing');
  preset.config.bins = [
    AdvancedMapAnalyticsBinSchema.parse({ min: 0, max: 10, label: 'Low', color: '#ff0000' }),
    AdvancedMapAnalyticsBinSchema.parse({ min: 10, max: null, label: 'High', color: '#00ff00' }),
  ];
  return preset;
}

function renderStatefulBinsHook(initialState: AdvancedMapAnalyticsUrlState, activeValues?: ActiveValues) {
  return renderHook(() => useStatefulBins(initialState, activeValues));
}

function createStateWithExistingPreset() {
  const series = createDefaultAdvancedMapAnalyticsSeries('line-items-aggregated-yearly');
  const existingPreset = createExistingPreset();
  const mapState = AdvancedMapAnalyticsUrlStateSchema.parse({
    series: [series],
    activeSeriesId: series.id,
    binsPresets: [existingPreset],
  });
  return { mapState, existingPreset };
}

describe('useAdvancedMapAnalyticsBins', () => {
  it('explains a missing preset or an active preset without a series', () => {
    const { mapState, existingPreset } = createStateWithExistingPreset();
    const missing = renderStatefulBinsHook({ ...mapState, activeBinPresetId: 'missing' });
    expect(missing.result.current.bins.combinedWarnings[0]?.message).toBe('The active bins preset no longer exists.');
    const inactive = renderStatefulBinsHook({ ...mapState, series: [], activeBinPresetId: existingPreset.id });
    expect(inactive.result.current.bins.combinedWarnings[0]?.message).toBe('An active bins preset exists but no active data series is selected.');
  });

  it('drops a newly added preset that is closed while it still has no classes', () => {
    const { mapState, existingPreset } = createStateWithExistingPreset();
    const { result } = renderStatefulBinsHook(mapState);

    act(() => {
      result.current.bins.addBinsPreset();
    });
    expect(result.current.mapState.binsPresets).toHaveLength(2);
    expect(result.current.bins.binsEditorState?.mode).toBe('add');

    act(() => {
      result.current.bins.closeBinsEditor();
    });

    expect(result.current.bins.binsEditorState).toBeNull();
    expect(result.current.mapState.binsPresets.map((preset) => preset.id)).toEqual([existingPreset.id]);
  });

  it('keeps a newly added preset once valid classes were applied before closing', () => {
    const { mapState } = createStateWithExistingPreset();
    const { result } = renderStatefulBinsHook(mapState);

    act(() => {
      result.current.bins.addBinsPreset();
    });
    const addedPreset = result.current.bins.modalBinsPreset;
    if (!addedPreset) {
      throw new Error('Expected the added preset to be open in the editor');
    }

    act(() => {
      const applied = result.current.bins.applyBinsPreset({
        ...addedPreset,
        config: {
          ...addedPreset.config,
          bins: [AdvancedMapAnalyticsBinSchema.parse({ min: 0, max: null, label: 'All', color: '#123456' })],
        },
      });
      expect(applied.ok).toBe(true);
      result.current.bins.closeBinsEditor();
    });

    expect(result.current.mapState.binsPresets).toHaveLength(2);
    expect(result.current.mapState.binsPresets[1]?.config.bins).toHaveLength(1);
  });

  it('keeps an existing preset unchanged when its editor is closed without applying', () => {
    const { mapState, existingPreset } = createStateWithExistingPreset();
    const { result } = renderStatefulBinsHook(mapState);

    act(() => {
      result.current.bins.editBinsPreset(existingPreset.id);
    });
    act(() => {
      result.current.bins.closeBinsEditor();
    });

    expect(result.current.mapState.binsPresets).toEqual([existingPreset]);
  });

  it('stores a new preset with classes generated from the active values', () => {
    const { mapState } = createStateWithExistingPreset();
    const { result } = renderStatefulBinsHook(mapState, ACTIVE_VALUES);

    act(() => {
      result.current.bins.addBinsPreset();
    });

    const addedPreset = result.current.mapState.binsPresets[1];
    expect(addedPreset?.config.bins).toHaveLength(5);
    expect(addedPreset?.config.bins[0]?.label).toBe('Label 1');
    expect(addedPreset?.config.noData.label).toBe('No data');
    expect(addedPreset?.config.bins[0]?.min).toBeLessThanOrEqual(12);
    expect(addedPreset?.config.bins[4]?.max).toBeNull();
    expect(addedPreset && validateBinsConfig(addedPreset.config).isValid).toBe(true);
    expect(result.current.bins.modalBinsPreset).toEqual(addedPreset);
  });

  it('keeps a new preset with its generated classes when invalid edits are discarded', () => {
    const { mapState } = createStateWithExistingPreset();
    render(<BinsEditorHarness initialState={mapState} activeValues={ACTIVE_VALUES} />);

    fireEvent.click(screen.getByRole('button', { name: 'Add new preset' }));
    expect(screen.getByTestId('preset-class-counts')).toHaveTextContent('2,5');

    const minInputs = screen.getAllByPlaceholderText('Min');
    fireEvent.change(minInputs[1], { target: { value: '-50' } });
    fireEvent.blur(minInputs[1]);
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    fireEvent.click(screen.getByRole('button', { name: 'Discard & close' }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByTestId('preset-class-counts')).toHaveTextContent('2,5');
  });

  it('does not overwrite preset bins when regenerate has no finite active values', () => {
    const series = createDefaultAdvancedMapAnalyticsSeries('line-items-aggregated-yearly');
    const preset = createDefaultAdvancedMapAnalyticsBinsPreset('Preset 1');
    preset.config.bins = [AdvancedMapAnalyticsBinSchema.parse({
      min: 0,
      max: null,
      label: '>=0',
      color: '#ff0000',
    })];

    const mapState = AdvancedMapAnalyticsUrlStateSchema.parse({
      series: [series],
      activeSeriesId: series.id,
      binsPresets: [preset],
      activeBinPresetId: preset.id,
    });

    const updateState = vi.fn();

    const { result } = renderHook(() =>
      useAdvancedMapAnalyticsBins({
        mapState,
        updateState,
        activeSeries: series,
        activeSeriesId: series.id,
        activeValues: undefined,
        seriesWarnings: [],
      })
    );

    let didRegenerate = true;
    act(() => {
      didRegenerate = result.current.regenerateBinsPreset(preset.id);
    });

    expect(didRegenerate).toBe(false);
    expect(updateState).not.toHaveBeenCalled();
  });
});
