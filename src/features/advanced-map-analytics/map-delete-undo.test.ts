import { produce } from 'immer';
import { describe, expect, it, vi } from 'vitest';
import {
  AdvancedMapAnalyticsUrlStateSchema,
  createDefaultAdvancedMapAnalyticsSeries,
} from '@/schemas/advanced-map-analytics';
import {
  createDeleteUndoToastHandlers,
  isSameEditableMapState,
  restoreMapStateBeforeDelete,
  type DeleteUndoActions,
} from './map-delete-undo';

function createState() {
  const firstSeries = createDefaultAdvancedMapAnalyticsSeries('line-items-aggregated-yearly');
  firstSeries.id = 'series_first';
  const boundSeries = createDefaultAdvancedMapAnalyticsSeries('line-items-aggregated-yearly');
  boundSeries.id = 'series_bound';
  boundSeries.groupWorkspaceId = 'manual-map-groups';

  return AdvancedMapAnalyticsUrlStateSchema.parse({
    series: [firstSeries, boundSeries],
    activeSeriesId: firstSeries.id,
    activeGroupWorkspaceId: 'manual-map-groups',
    groupWorkspaces: [
      {
        id: 'manual-map-groups',
        key: 'manual',
        label: 'Manual groups',
        groups: [
          { id: 'grp_north', label: 'North', memberSirutaCodes: ['1001', '2002'], primarySirutaCode: '1001' },
          { id: 'grp_south', label: 'South', memberSirutaCodes: ['3003'] },
        ],
      },
    ],
    valueFilters: { rules: [{ id: 'rule_low', kind: 'threshold' }] },
    binsPresets: [{ id: 'preset_quartiles', label: 'Quartiles' }],
    activeBinPresetId: 'preset_quartiles',
    mapCenter: [45.9, 24.9],
    mapZoom: 7,
  });
}

describe('isSameEditableMapState', () => {
  it('treats the store re-parse of a deleted state as the same state', () => {
    const stateAfterDelete = produce(createState(), (draft) => {
      draft.groupWorkspaces = [];
      draft.activeGroupWorkspaceId = undefined;
      draft.series[1].groupWorkspaceId = undefined;
    });
    const storedState = AdvancedMapAnalyticsUrlStateSchema.parse(stateAfterDelete);

    expect(storedState).not.toBe(stateAfterDelete);
    expect(isSameEditableMapState(storedState, stateAfterDelete)).toBe(true);
  });

  it('ignores key order and keys left undefined', () => {
    const state = createState();
    const reordered = Object.fromEntries(Object.entries(state).reverse()) as typeof state;
    const withUndefinedKey = { ...state, activeBinPresetId: undefined };
    const withoutKey = { ...state };
    delete withoutKey.activeBinPresetId;

    expect(isSameEditableMapState(reordered, state)).toBe(true);
    expect(isSameEditableMapState(withUndefinedKey, withoutKey)).toBe(true);
  });

  it('ignores the camera and folded panels', () => {
    const state = createState();
    const moved = {
      ...state,
      mapCenter: [44.4, 26.1] as [number, number],
      mapZoom: 11,
      seriesPanelCollapsed: true,
      configPanelCollapsed: true,
      valueFiltersPanelCollapsed: true,
      binsPanelCollapsed: true,
    };

    expect(isSameEditableMapState(moved, state)).toBe(true);
  });

  it('sees any other change, however deep', () => {
    const state = createState();

    expect(
      isSameEditableMapState(
        produce(state, (draft) => {
          draft.groupWorkspaces[0].groups[0].memberSirutaCodes.reverse();
        }),
        state
      )
    ).toBe(false);
    expect(
      isSameEditableMapState(
        produce(state, (draft) => {
          draft.series[0].label = 'Renamed';
        }),
        state
      )
    ).toBe(false);
    expect(isSameEditableMapState({ ...state, activeView: 'table' }, state)).toBe(false);
    expect(
      isSameEditableMapState(
        produce(state, (draft) => {
          draft.analysisReport.sections.groups = false;
        }),
        state
      )
    ).toBe(false);
  });
});

describe('restoreMapStateBeforeDelete', () => {
  it('takes the records from before the delete and the camera and panels from now', () => {
    const stateBefore = createState();
    const currentState = produce(stateBefore, (draft) => {
      draft.series = [];
      draft.mapCenter = [44.4, 26.1];
      draft.mapZoom = 11;
      draft.binsPanelCollapsed = true;
    });

    const restored = restoreMapStateBeforeDelete({ stateBefore, currentState });

    expect(restored).toEqual({
      ...stateBefore,
      mapCenter: [44.4, 26.1],
      mapZoom: 11,
      binsPanelCollapsed: true,
    });
  });
});

describe('createDeleteUndoToastHandlers', () => {
  it('hands the live actions only its entry id and does nothing once they are gone', () => {
    const undo = vi.fn();
    const forget = vi.fn();
    const actionsRef: { current: DeleteUndoActions | null } = { current: { undo, forget } };
    const handlers = createDeleteUndoToastHandlers({ entryId: 7, actionsRef });

    handlers.undo();
    handlers.forget();
    expect(undo).toHaveBeenCalledWith(7);
    expect(forget).toHaveBeenCalledWith(7);

    actionsRef.current = null;
    expect(() => {
      handlers.undo();
      handlers.forget();
    }).not.toThrow();
    expect(undo).toHaveBeenCalledTimes(1);
    expect(forget).toHaveBeenCalledTimes(1);
  });
});
