import 'fake-indexeddb/auto';
import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { toast } from 'sonner';
import { AdvancedMapAnalyticsUrlStateSchema } from '@/schemas/advanced-map-analytics';
import {
  deleteLocalMapSnapshotsDatabase,
  listLocalMapSnapshots,
} from '@/features/advanced-map-analytics/local-snapshots/local-map-snapshots-db';
import { setResumeBarrier } from '@/features/maps-hub/utils/resume-barrier';
import { useMapLocalSnapshots } from './use-map-local-snapshots';

// The list read can be held, to stand for an autosave caught in the middle of its IndexedDB work.
const gate = vi.hoisted(() => ({ hold: null as Promise<void> | null }));
vi.mock('@/features/advanced-map-analytics/local-snapshots/local-map-snapshots-db', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/features/advanced-map-analytics/local-snapshots/local-map-snapshots-db')>();
  return {
    ...actual,
    listLocalMapSnapshots: async (mapId: string) => {
      if (gate.hold) await gate.hold;
      return actual.listLocalMapSnapshots(mapId);
    },
  };
});
vi.mock('sonner', () => ({ toast: Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn() }) }));

async function waitForAutosaveCycle(): Promise<void> {
  await act(async () => {
    await new Promise((resolve) => {
      window.setTimeout(resolve, 2_200);
    });
  });
}

describe('useMapLocalSnapshots', () => {
  beforeEach(async () => {
    gate.hold = null;
    window.localStorage.clear();
    await deleteLocalMapSnapshotsDatabase();
  });

  afterEach(async () => {
    await deleteLocalMapSnapshotsDatabase();
  });

  it('post-Astra M2: an autosave caught mid-way writes nothing once the map is back to its saved state', async () => {
    const saved = AdvancedMapAnalyticsUrlStateSchema.parse({ mapName: 'Saved map' });
    const edited = AdvancedMapAnalyticsUrlStateSchema.parse({ mapName: 'Edited map' });
    const { result, rerender } = renderHook(
      ({ mapState }) => useMapLocalSnapshots({ mapId: 'map_1', mapState, mapDescription: '', currentVisibility: 'private', enabled: true }),
      { initialProps: { mapState: saved } }
    );
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    act(() => {
      result.current.markCurrentAsSaved();
    });

    let release: () => void = () => undefined;
    gate.hold = new Promise<void>((resolve) => {
      release = resolve;
    });
    rerender({ mapState: edited });
    await waitForAutosaveCycle(); // the autosave has started and waits on its list read
    rerender({ mapState: saved }); // undo: clean again
    expect(result.current.isDirty).toBe(false);

    gate.hold = null;
    release();
    await waitForAutosaveCycle();
    expect(await listLocalMapSnapshots('map_1')).toHaveLength(0);
  }, 15_000);

  it('post-Astra M3: a local version no longer there is said, and the list is read again', async () => {
    const state = AdvancedMapAnalyticsUrlStateSchema.parse({ mapName: 'Map' });
    const { result } = renderHook(() =>
      useMapLocalSnapshots({ mapId: 'map_1', mapState: state, mapDescription: '', currentVisibility: 'private', enabled: true })
    );
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.refreshSnapshots).toBeTypeOf('function');

    let restored: unknown = 'not yet';
    await act(async () => {
      restored = await result.current.restoreSnapshot(404);
    });
    expect(restored).toBeNull();
    expect(toast.error).toHaveBeenCalledWith('This version is no longer in this browser.');
  });

  it('Owner (keep backups): an edit after the resume barrier writes a new automatic version, the kept one untouched', async () => {
    const saved = AdvancedMapAnalyticsUrlStateSchema.parse({ mapName: 'Saved map' });
    const first = AdvancedMapAnalyticsUrlStateSchema.parse({ mapName: 'First edit' });
    const later = AdvancedMapAnalyticsUrlStateSchema.parse({ mapName: 'Later edit' });
    const { result, rerender } = renderHook(
      ({ mapState }) => useMapLocalSnapshots({ mapId: 'map_1', mapState, mapDescription: '', currentVisibility: 'private', enabled: true }),
      { initialProps: { mapState: saved } }
    );
    act(() => {
      result.current.markCurrentAsSaved();
    });
    rerender({ mapState: first });
    await waitForAutosaveCycle();
    await waitFor(() => expect(result.current.snapshots).toHaveLength(1));

    // Back to the saved map: the barrier. Then another edit, within the five minutes an automatic version coalesces.
    rerender({ mapState: saved });
    await new Promise((resolve) => setTimeout(resolve, 5));
    setResumeBarrier('map_1');
    await new Promise((resolve) => setTimeout(resolve, 5));
    rerender({ mapState: later });
    await waitForAutosaveCycle();

    await waitFor(() => expect(result.current.snapshots).toHaveLength(2));
    expect(result.current.snapshots.map((snapshot) => snapshot.mapState.mapName).sort()).toEqual(['First edit', 'Later edit']);
  }, 15_000);

  it('autosaves after debounce and deduplicates by comparable hash', async () => {
    const initialMapState = AdvancedMapAnalyticsUrlStateSchema.parse({ mapName: 'Initial map' });
    const updatedMapState = AdvancedMapAnalyticsUrlStateSchema.parse({ mapName: 'Updated map' });

    const { result, rerender } = renderHook(
      ({ mapState }) =>
        useMapLocalSnapshots({
          mapId: 'map_1',
          mapState,
          mapDescription: '',
          currentVisibility: 'private',
          enabled: true,
        }),
      { initialProps: { mapState: initialMapState } }
    );

    act(() => {
      result.current.markCurrentAsSaved();
    });

    rerender({ mapState: updatedMapState });
    await waitForAutosaveCycle();

    await waitFor(() => {
      expect(result.current.snapshots).toHaveLength(1);
    });
    expect(result.current.snapshots[0].mapState.mapName).toBe('Updated map');

    rerender({ mapState: updatedMapState });
    await waitForAutosaveCycle();

    await waitFor(() => {
      expect(result.current.snapshots).toHaveLength(1);
    });
  }, 15_000);

  it('keeps with an automatic version the title the map was opened under', async () => {
    const opened = AdvancedMapAnalyticsUrlStateSchema.parse({ mapName: 'Harta' });
    const typed = AdvancedMapAnalyticsUrlStateSchema.parse({ mapName: 'Titlul scris' });
    const { result, rerender } = renderHook(
      ({ mapState }) =>
        useMapLocalSnapshots({ mapId: 'map_1', mapState, mapDescription: '', currentVisibility: 'private', openedTitle: 'Harta', enabled: true }),
      { initialProps: { mapState: opened } }
    );
    act(() => {
      result.current.markCurrentAsSaved();
    });

    rerender({ mapState: typed });
    await waitForAutosaveCycle();

    await waitFor(() => expect(result.current.snapshots).toHaveLength(1));
    expect(result.current.snapshots[0]).toMatchObject({ source: 'auto', openedTitle: 'Harta' });
  }, 15_000);

  it('coalesces recent autosaves into a single auto snapshot entry', async () => {
    const firstState = AdvancedMapAnalyticsUrlStateSchema.parse({ mapName: 'Version one' });
    const secondState = AdvancedMapAnalyticsUrlStateSchema.parse({ mapName: 'Version two' });
    const { result, rerender } = renderHook(
      ({ mapState }) =>
        useMapLocalSnapshots({
          mapId: 'map_1',
          mapState,
          mapDescription: '',
          currentVisibility: 'private',
          enabled: true,
        }),
      { initialProps: { mapState: firstState } }
    );

    act(() => {
      result.current.markCurrentAsSaved();
    });

    rerender({ mapState: secondState });
    await waitForAutosaveCycle();

    await waitFor(() => {
      expect(result.current.snapshots).toHaveLength(1);
    });
    const firstSnapshotId = result.current.snapshots[0].id;

    rerender({
      mapState: AdvancedMapAnalyticsUrlStateSchema.parse({ mapName: 'Version three' }),
    });

    await waitForAutosaveCycle();

    await waitFor(() => {
      expect(result.current.snapshots).toHaveLength(1);
    });
    expect(result.current.snapshots[0].id).toBe(firstSnapshotId);
    expect(result.current.snapshots[0].mapState.mapName).toBe('Version three');
  }, 15_000);

  it('does not report dirty state or autosave before baseline is ready', async () => {
    const initialMapState = AdvancedMapAnalyticsUrlStateSchema.parse({ mapName: 'Initial map' });
    const updatedMapState = AdvancedMapAnalyticsUrlStateSchema.parse({ mapName: 'Updated map' });

    const { result, rerender } = renderHook(
      ({ mapState, isBaselineReady }) =>
        useMapLocalSnapshots({
          mapId: 'map_1',
          mapState,
          mapDescription: '',
          currentVisibility: 'private',
          enabled: true,
          isBaselineReady,
        }),
      {
        initialProps: {
          mapState: initialMapState,
          isBaselineReady: false,
        },
      }
    );

    rerender({
      mapState: updatedMapState,
      isBaselineReady: false,
    });
    await waitForAutosaveCycle();

    await waitFor(() => {
      expect(result.current.snapshots).toHaveLength(0);
      expect(result.current.isDirty).toBe(false);
    });

    rerender({
      mapState: updatedMapState,
      isBaselineReady: true,
    });

    await waitFor(() => {
      expect(result.current.isDirty).toBe(true);
    });
    await waitForAutosaveCycle();

    await waitFor(() => {
      expect(result.current.snapshots).toHaveLength(1);
    });
  }, 20_000);
});
