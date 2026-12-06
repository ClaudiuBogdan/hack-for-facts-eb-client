import type { AdvancedMapAnalyticsUrlState } from '@/schemas/advanced-map-analytics';

type MapState = AdvancedMapAnalyticsUrlState;

// The camera and folded panels are view state: they do not end an undo, and an undo keeps them as they are now.
function pickViewFields(state: MapState) {
  return {
    mapCenter: state.mapCenter,
    mapZoom: state.mapZoom,
    seriesPanelCollapsed: state.seriesPanelCollapsed,
    configPanelCollapsed: state.configPanelCollapsed,
    valueFiltersPanelCollapsed: state.valueFiltersPanelCollapsed,
    binsPanelCollapsed: state.binsPanelCollapsed,
  } satisfies Partial<MapState>;
}

// The editor store re-parses every state it receives, so the same content comes back in new objects, with keys
// in another order and absent optional keys where the handler left `undefined`.
function isDeepEqual(first: unknown, second: unknown): boolean {
  if (Object.is(first, second)) {
    return true;
  }

  if (typeof first !== 'object' || typeof second !== 'object' || first === null || second === null) {
    return false;
  }

  if (Array.isArray(first) || Array.isArray(second)) {
    return (
      Array.isArray(first) &&
      Array.isArray(second) &&
      first.length === second.length &&
      first.every((item, index) => isDeepEqual(item, second[index]))
    );
  }

  const firstRecord = first as Record<string, unknown>;
  const secondRecord = second as Record<string, unknown>;
  const keys = new Set([...Object.keys(firstRecord), ...Object.keys(secondRecord)]);
  return [...keys].every((key) => isDeepEqual(firstRecord[key], secondRecord[key]));
}

export function isSameEditableMapState(first: MapState, second: MapState): boolean {
  return isDeepEqual({ ...first, ...pickViewFields(second) }, second);
}

export interface DeleteUndoActions {
  readonly undo: (entryId: number) => void;
  readonly forget: (entryId: number) => void;
}

// Built outside the component: sonner keeps a notice's callbacks after it closes, so they hold only an id and the
// ref to the live actions, never a closure that reaches a map snapshot.
export function createDeleteUndoToastHandlers({
  entryId,
  actionsRef,
}: {
  readonly entryId: number;
  readonly actionsRef: { readonly current: DeleteUndoActions | null };
}) {
  return {
    undo: () => actionsRef.current?.undo(entryId),
    forget: () => actionsRef.current?.forget(entryId),
  };
}

export function restoreMapStateBeforeDelete({
  stateBefore,
  currentState,
}: {
  readonly stateBefore: MapState;
  readonly currentState: MapState;
}): MapState {
  return { ...stateBefore, ...pickViewFields(currentState) };
}
