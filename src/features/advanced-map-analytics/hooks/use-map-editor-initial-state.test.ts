import { renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AdvancedMapAnalyticsUrlStateSchema } from '@/schemas/advanced-map-analytics';
import type { AdvancedMapAnalyticsMapDetail } from '@/features/advanced-map-analytics/api/schemas';
import { createComparableMapEditorHash } from '@/features/advanced-map-analytics/local-snapshots/map-editor-dirty-state';

const getLatestLocalMapSnapshotMock = vi.fn();

vi.mock('@/features/advanced-map-analytics/local-snapshots/local-map-snapshots-db', () => ({
  getLatestLocalMapSnapshot: (...args: unknown[]) => getLatestLocalMapSnapshotMock(...args),
}));

function createMapQueryData(
  overrides: Partial<AdvancedMapAnalyticsMapDetail> = {}
): AdvancedMapAnalyticsMapDetail {
  return {
    id: 'map1',
    title: 'Test map',
    description: null,
    state: 'private',
    publicId: null,
    snapshotCount: 1,
    lastSnapshotId: null,
    createdAt: '2026-03-01T10:00:00.000Z',
    updatedAt: '2026-03-01T10:00:00.000Z',
    lastSnapshot: {
      snapshotId: 'snap1',
      createdAt: '2026-03-01T10:00:00.000Z',
      schemaVersion: 1,
      stateAtSave: 'private',
      title: 'Test map',
      description: null,
      config: AdvancedMapAnalyticsUrlStateSchema.parse({ mapName: 'Server map' }),
    },
    ...overrides,
  };
}

function createDeferredPromise<T>() {
  let resolvePromise: ((value: T) => void) | undefined;
  const promise = new Promise<T>((resolve) => {
    resolvePromise = resolve;
  });

  return {
    promise,
    resolve: (value: T) => {
      resolvePromise?.(value);
    },
  };
}

const defaultDraftMapState = AdvancedMapAnalyticsUrlStateSchema.parse({ mapName: 'Draft map' });

type MapState = ReturnType<typeof AdvancedMapAnalyticsUrlStateSchema.parse>;
/** A state as the editor opens it: under the map's title (`createMapQueryData`'s „Test map” unless given). */
const titled = (state: MapState, title = 'Test map'): MapState => ({ ...state, mapName: title });

describe('useMapEditorInitialState', () => {
  beforeEach(() => {
    getLatestLocalMapSnapshotMock.mockReset();
    getLatestLocalMapSnapshotMock.mockResolvedValue(null);
    window.history.replaceState(null, '', '/maps/editor/map1');
  });

  it('resolves server state and sets baseline hash when no local or session draft is newer', async () => {
    const setMapState = vi.fn();
    const setBaselineFromHash = vi.fn();
    const setMapDescriptionDraft = vi.fn();
    const setIsInitialStateResolved = vi.fn();
    const mapQueryData = createMapQueryData({ description: 'Server description' });

    const { useMapEditorInitialState } = await import('./use-map-editor-initial-state');

    renderHook(() =>
      useMapEditorInitialState({
        mapId: 'map1',
        mapQueryData,
        isMapQueryFetching: false,
        draftMapState: defaultDraftMapState,
        draftMapDescription: '',
        draftUpdatedAt: null,
        draftOpenedTitle: null,
        isLoaded: true,
        isSignedIn: true,
        setMapState,
        setBaselineFromHash,
        setMapDescriptionDraft,
        setIsInitialStateResolved,
        setDraftOpenedTitle: vi.fn(),
      })
    );

    const expectedHash = createComparableMapEditorHash(
      titled(mapQueryData.lastSnapshot.config),
      'Server description'
    );

    await waitFor(() => {
      expect(setBaselineFromHash).toHaveBeenCalledWith(expectedHash);
      expect(setMapState).toHaveBeenCalledWith(titled(mapQueryData.lastSnapshot.config));
      expect(setMapDescriptionDraft).toHaveBeenCalledWith('Server description');
      expect(setIsInitialStateResolved).toHaveBeenCalledWith(true);
    });
  });

  it('opens the saved map when the newer automatic version cannot be read', async () => {
    const setMapState = vi.fn();
    const setMapDescriptionDraft = vi.fn();
    const setIsInitialStateResolved = vi.fn();
    const saved = createMapQueryData({ description: 'Server description' });
    const mapQueryData = { ...saved, lastSnapshot: { ...saved.lastSnapshot, config: { ...saved.lastSnapshot.config, mapZoom: 9 } } };
    getLatestLocalMapSnapshotMock.mockResolvedValue({
      id: 1,
      mapId: 'map1',
      updatedAt: '2026-03-01T11:00:00.000Z',
      source: 'auto',
      mapState: { ...defaultDraftMapState, mapZoom: 99 },
      mapDescription: 'Local description',
    });
    const { useMapEditorInitialState } = await import('./use-map-editor-initial-state');

    renderHook(() =>
      useMapEditorInitialState({
        mapId: 'map1',
        mapQueryData,
        isMapQueryFetching: false,
        draftMapState: defaultDraftMapState,
        draftMapDescription: '',
        draftUpdatedAt: null,
        draftOpenedTitle: null,
        isLoaded: true,
        isSignedIn: true,
        setMapState,
        setBaselineFromHash: vi.fn(),
        setMapDescriptionDraft,
        setIsInitialStateResolved,
        setDraftOpenedTitle: vi.fn(),
      })
    );

    await waitFor(() => expect(setIsInitialStateResolved).toHaveBeenCalledWith(true));
    expect(setMapState.mock.calls).toEqual([[titled(mapQueryData.lastSnapshot.config)]]);
    expect(setMapDescriptionDraft).toHaveBeenCalledWith('Server description');
  });

  it('prefers newer local snapshot over server snapshot', async () => {
    const setMapState = vi.fn();
    const setBaselineFromHash = vi.fn();
    const setMapDescriptionDraft = vi.fn();
    const setIsInitialStateResolved = vi.fn();
    const localMapState = AdvancedMapAnalyticsUrlStateSchema.parse({ mapName: 'Local draft' });
    const mapQueryData = createMapQueryData({
      lastSnapshot: {
        snapshotId: 'snap1',
        createdAt: '2026-03-01T10:00:00.000Z',
        schemaVersion: 1,
        stateAtSave: 'private',
        title: 'Test map',
        description: null,
        config: AdvancedMapAnalyticsUrlStateSchema.parse({ mapName: 'Server map' }),
      },
    });

    getLatestLocalMapSnapshotMock.mockResolvedValue({
      id: 1,
      mapId: 'map1',
      createdAt: '2026-03-01T11:00:00.000Z',
      updatedAt: '2026-03-01T11:00:00.000Z',
      source: 'auto',
      description: null,
      stateAtSave: 'private',
      mapState: localMapState,
      mapDescription: 'Local description',
      comparableHash: 'hash_local',
    });

    const { useMapEditorInitialState } = await import('./use-map-editor-initial-state');

    renderHook(() =>
      useMapEditorInitialState({
        mapId: 'map1',
        mapQueryData,
        isMapQueryFetching: false,
        draftMapState: defaultDraftMapState,
        draftMapDescription: '',
        draftUpdatedAt: null,
        draftOpenedTitle: null,
        isLoaded: true,
        isSignedIn: true,
        setMapState,
        setBaselineFromHash,
        setMapDescriptionDraft,
        setIsInitialStateResolved,
        setDraftOpenedTitle: vi.fn(),
      })
    );

    await waitFor(() => {
      expect(setMapState).toHaveBeenCalledWith(titled(localMapState));
      expect(setMapDescriptionDraft).toHaveBeenCalledWith('Local description');
      expect(setIsInitialStateResolved).toHaveBeenCalledWith(true);
    });
  });

  it('prefers newer session draft over local snapshot and server snapshot', async () => {
    const setMapState = vi.fn();
    const setBaselineFromHash = vi.fn();
    const setMapDescriptionDraft = vi.fn();
    const setIsInitialStateResolved = vi.fn();
    const sessionDraftState = AdvancedMapAnalyticsUrlStateSchema.parse({ mapName: 'Session draft' });
    const localMapState = AdvancedMapAnalyticsUrlStateSchema.parse({ mapName: 'Local draft' });

    const mapQueryData = createMapQueryData({
      lastSnapshot: {
        snapshotId: 'snap1',
        createdAt: '2026-03-01T10:00:00.000Z',
        schemaVersion: 1,
        stateAtSave: 'private',
        title: 'Test map',
        description: null,
        config: AdvancedMapAnalyticsUrlStateSchema.parse({ mapName: 'Server map' }),
      },
    });

    getLatestLocalMapSnapshotMock.mockResolvedValue({
      id: 1,
      mapId: 'map1',
      createdAt: '2026-03-01T11:00:00.000Z',
      updatedAt: '2026-03-01T11:00:00.000Z',
      source: 'auto',
      description: null,
      stateAtSave: 'private',
      mapState: localMapState,
      mapDescription: 'Local description',
      comparableHash: 'hash_local',
    });

    const { useMapEditorInitialState } = await import('./use-map-editor-initial-state');

    renderHook(() =>
      useMapEditorInitialState({
        mapId: 'map1',
        mapQueryData,
        isMapQueryFetching: false,
        draftMapState: sessionDraftState,
        draftMapDescription: 'Session description',
        draftUpdatedAt: '2026-03-01T12:00:00.000Z',
        draftOpenedTitle: null,
        isLoaded: true,
        isSignedIn: true,
        setMapState,
        setBaselineFromHash,
        setMapDescriptionDraft,
        setIsInitialStateResolved,
        setDraftOpenedTitle: vi.fn(),
      })
    );

    await waitFor(() => {
      expect(setMapState).toHaveBeenCalledWith(titled(sessionDraftState));
      expect(setMapDescriptionDraft).toHaveBeenCalledWith('Session description');
      expect(setIsInitialStateResolved).toHaveBeenCalledWith(true);
    });
  });

  it('re-resolves with updated draft input before initial resolution completes', async () => {
    const setMapState = vi.fn();
    const setBaselineFromHash = vi.fn();
    const setMapDescriptionDraft = vi.fn();
    const setIsInitialStateResolved = vi.fn();
    const firstResolutionDeferred = createDeferredPromise<null>();
    const updatedDraftState = AdvancedMapAnalyticsUrlStateSchema.parse({ mapName: 'Updated draft', activeSeriesId: 'updated' });
    const mapQueryData = createMapQueryData({
      lastSnapshot: {
        snapshotId: 'snap1',
        createdAt: '2026-03-01T10:00:00.000Z',
        schemaVersion: 1,
        stateAtSave: 'private',
        title: 'Test map',
        description: null,
        config: AdvancedMapAnalyticsUrlStateSchema.parse({ mapName: 'Server map' }),
      },
    });

    getLatestLocalMapSnapshotMock
      .mockReturnValueOnce(firstResolutionDeferred.promise)
      .mockResolvedValueOnce(null);

    const { useMapEditorInitialState } = await import('./use-map-editor-initial-state');
    const initialDraftProps: {
      draftMapState: ReturnType<typeof AdvancedMapAnalyticsUrlStateSchema.parse>;
      draftMapDescription: string;
      draftUpdatedAt: string | null;
    } = {
      draftMapState: defaultDraftMapState,
      draftMapDescription: '',
      draftUpdatedAt: null,
    };
    const { rerender } = renderHook(
      ({
        draftMapState,
        draftMapDescription,
        draftUpdatedAt,
        isMapQueryFetching,
      }: {
        draftMapState: ReturnType<typeof AdvancedMapAnalyticsUrlStateSchema.parse>;
        draftMapDescription: string;
        draftUpdatedAt: string | null;
        isMapQueryFetching: boolean;
      }) =>
        useMapEditorInitialState({
          mapId: 'map1',
          mapQueryData,
          isMapQueryFetching,
          draftMapState,
          draftMapDescription,
          draftUpdatedAt,
          draftOpenedTitle: null,
          isLoaded: true,
          isSignedIn: true,
          setMapState,
          setBaselineFromHash,
          setMapDescriptionDraft,
          setIsInitialStateResolved,
          setDraftOpenedTitle: vi.fn(),
        }),
      {
        initialProps: {
          ...initialDraftProps,
          isMapQueryFetching: false,
        },
      }
    );

    rerender({
      draftMapState: updatedDraftState,
      draftMapDescription: 'Updated draft description',
      draftUpdatedAt: '2026-03-01T12:00:00.000Z',
      isMapQueryFetching: false,
    });
    firstResolutionDeferred.resolve(null);

    await waitFor(() => {
      expect(setMapState).toHaveBeenCalledWith(titled(updatedDraftState));
      expect(setMapDescriptionDraft).toHaveBeenCalledWith('Updated draft description');
      expect(setIsInitialStateResolved).toHaveBeenCalledWith(true);
    });
    expect(setMapState).toHaveBeenCalledTimes(1);
  });

  it('does not resolve when auth is not loaded', async () => {
    const setIsInitialStateResolved = vi.fn();
    const mapQueryData = createMapQueryData();

    const { useMapEditorInitialState } = await import('./use-map-editor-initial-state');

    renderHook(() =>
      useMapEditorInitialState({
        mapId: 'map1',
        mapQueryData,
        isMapQueryFetching: false,
        draftMapState: defaultDraftMapState,
        draftMapDescription: '',
        draftUpdatedAt: null,
        draftOpenedTitle: null,
        isLoaded: false,
        isSignedIn: false,
        setMapState: vi.fn(),
        setBaselineFromHash: vi.fn(),
        setMapDescriptionDraft: vi.fn(),
        setIsInitialStateResolved,
        setDraftOpenedTitle: vi.fn(),
      })
    );

    expect(setIsInitialStateResolved).not.toHaveBeenCalledWith(true);
  });

  it('resets initial-state resolution when mapId changes', async () => {
    const setMapDescriptionDraft = vi.fn();
    const setIsInitialStateResolved = vi.fn();
    const mapQueryData = createMapQueryData();

    const { useMapEditorInitialState } = await import('./use-map-editor-initial-state');

    const { rerender } = renderHook(
      ({ mapId }: { mapId: string }) =>
        useMapEditorInitialState({
          mapId,
          mapQueryData,
          isMapQueryFetching: false,
          draftMapState: defaultDraftMapState,
          draftMapDescription: '',
          draftUpdatedAt: null,
          draftOpenedTitle: null,
          isLoaded: true,
          isSignedIn: true,
          setMapState: vi.fn(),
          setBaselineFromHash: vi.fn(),
          setMapDescriptionDraft,
          setIsInitialStateResolved,
          setDraftOpenedTitle: vi.fn(),
        }),
      { initialProps: { mapId: 'map1' } }
    );

    await waitFor(() => {
      expect(setIsInitialStateResolved).toHaveBeenCalledWith(true);
    });

    setMapDescriptionDraft.mockClear();
    setIsInitialStateResolved.mockClear();

    rerender({ mapId: 'map2' });

    expect(setIsInitialStateResolved).toHaveBeenCalledWith(false);
    expect(setMapDescriptionDraft).not.toHaveBeenCalledWith('');
  });

  it('ignores stale async resolution after mapId changes', async () => {
    const setMapState = vi.fn();
    const setBaselineFromHash = vi.fn();
    const setMapDescriptionDraft = vi.fn();
    const setIsInitialStateResolved = vi.fn();
    const firstMapDeferredSnapshot = createDeferredPromise<{
      id: number;
      mapId: string;
      createdAt: string;
      updatedAt: string;
      source: 'auto';
      description: string | null;
      stateAtSave: 'private';
      mapState: ReturnType<typeof AdvancedMapAnalyticsUrlStateSchema.parse>;
      mapDescription: string;
      comparableHash: string;
    } | null>();
    const secondMapSnapshot = {
      id: 2,
      mapId: 'map2',
      createdAt: '2026-03-02T11:00:00.000Z',
      updatedAt: '2026-03-02T11:00:00.000Z',
      source: 'auto' as const,
      description: null,
      stateAtSave: 'private' as const,
      mapState: AdvancedMapAnalyticsUrlStateSchema.parse({ mapName: 'Map 2 local draft', activeSeriesId: 'map2' }),
      mapDescription: 'Map 2 local description',
      comparableHash: 'hash_map_2',
    };
    getLatestLocalMapSnapshotMock
      .mockReturnValueOnce(firstMapDeferredSnapshot.promise)
      .mockResolvedValueOnce(secondMapSnapshot);

    const { useMapEditorInitialState } = await import('./use-map-editor-initial-state');
    const { rerender } = renderHook(
      ({ mapId, mapQueryData }: { mapId: string; mapQueryData: AdvancedMapAnalyticsMapDetail }) =>
        useMapEditorInitialState({
          mapId,
          mapQueryData,
          isMapQueryFetching: false,
          draftMapState: defaultDraftMapState,
          draftMapDescription: '',
          draftUpdatedAt: null,
          draftOpenedTitle: null,
          isLoaded: true,
          isSignedIn: true,
          setMapState,
          setBaselineFromHash,
          setMapDescriptionDraft,
          setIsInitialStateResolved,
          setDraftOpenedTitle: vi.fn(),
        }),
      {
        initialProps: {
          mapId: 'map1',
          mapQueryData: createMapQueryData({
            id: 'map1',
            lastSnapshot: {
              snapshotId: 'snap_map_1',
              createdAt: '2026-03-01T10:00:00.000Z',
              schemaVersion: 1,
              stateAtSave: 'private',
              title: 'Map 1',
              description: null,
              config: AdvancedMapAnalyticsUrlStateSchema.parse({ mapName: 'Map 1 server' }),
            },
          }),
        },
      }
    );

    rerender({
      mapId: 'map2',
      mapQueryData: createMapQueryData({
        id: 'map2',
        lastSnapshot: {
          snapshotId: 'snap_map_2',
          createdAt: '2026-03-02T10:00:00.000Z',
          schemaVersion: 1,
          stateAtSave: 'private',
          title: 'Map 2',
          description: null,
          config: AdvancedMapAnalyticsUrlStateSchema.parse({ mapName: 'Map 2 server' }),
        },
      }),
    });

    firstMapDeferredSnapshot.resolve({
      id: 1,
      mapId: 'map1',
      createdAt: '2026-03-01T11:00:00.000Z',
      updatedAt: '2026-03-01T11:00:00.000Z',
      source: 'auto',
      description: null,
      stateAtSave: 'private',
      mapState: AdvancedMapAnalyticsUrlStateSchema.parse({ mapName: 'Map 1 local draft', activeSeriesId: 'map1' }),
      mapDescription: 'Map 1 local description',
      comparableHash: 'hash_map_1',
    });

    await waitFor(() => {
      expect(setMapState).toHaveBeenCalledWith(titled(secondMapSnapshot.mapState));
      expect(setMapDescriptionDraft).toHaveBeenCalledWith(secondMapSnapshot.mapDescription);
      expect(setIsInitialStateResolved).toHaveBeenCalledWith(true);
    });
    expect(setMapState).not.toHaveBeenCalledWith(
      titled(AdvancedMapAnalyticsUrlStateSchema.parse({ mapName: 'Map 1 local draft', activeSeriesId: 'map1' }))
    );
    expect(setMapDescriptionDraft).not.toHaveBeenCalledWith('Map 1 local description');
  });

  it('still resolves initialization when local snapshot loading fails', async () => {
    const setMapState = vi.fn();
    const setBaselineFromHash = vi.fn();
    const setMapDescriptionDraft = vi.fn();
    const setIsInitialStateResolved = vi.fn();
    const mapQueryData = createMapQueryData({ description: 'Server description' });

    getLatestLocalMapSnapshotMock.mockRejectedValue(new Error('indexeddb unavailable'));

    const { useMapEditorInitialState } = await import('./use-map-editor-initial-state');

    renderHook(() =>
      useMapEditorInitialState({
        mapId: 'map1',
        mapQueryData,
        isMapQueryFetching: false,
        draftMapState: defaultDraftMapState,
        draftMapDescription: '',
        draftUpdatedAt: null,
        draftOpenedTitle: null,
        isLoaded: true,
        isSignedIn: true,
        setMapState,
        setBaselineFromHash,
        setMapDescriptionDraft,
        setIsInitialStateResolved,
        setDraftOpenedTitle: vi.fn(),
      })
    );

    await waitFor(() => {
      expect(setBaselineFromHash).toHaveBeenCalled();
      expect(setMapState).toHaveBeenCalledWith(titled(mapQueryData.lastSnapshot.config));
      expect(setMapDescriptionDraft).toHaveBeenCalledWith('Server description');
      expect(setIsInitialStateResolved).toHaveBeenCalledWith(true);
    });
  });

  it('waits for a pending map refetch before resolving initial state', async () => {
    const setMapState = vi.fn();
    const setBaselineFromHash = vi.fn();
    const setMapDescriptionDraft = vi.fn();
    const setIsInitialStateResolved = vi.fn();
    const cachedEmptyQueryData = createMapQueryData({
      title: 'Cached map',
      description: '',
      lastSnapshot: {
        snapshotId: 'snap_cached',
        createdAt: '2026-03-01T10:00:00.000Z',
        schemaVersion: 1,
        stateAtSave: 'private',
        title: 'Cached map',
        description: null,
        config: AdvancedMapAnalyticsUrlStateSchema.parse({}),
      },
    });
    const freshQueryData = createMapQueryData({
      title: 'Fresh map',
      description: 'Fresh description',
      lastSnapshot: {
        snapshotId: 'snap_fresh',
        createdAt: '2026-03-01T10:01:00.000Z',
        schemaVersion: 1,
        stateAtSave: 'private',
        title: 'Fresh map',
        description: null,
        config: AdvancedMapAnalyticsUrlStateSchema.parse({ mapName: 'Fresh map' }),
      },
    });

    const { useMapEditorInitialState } = await import('./use-map-editor-initial-state');
    const { rerender } = renderHook(
      ({
        mapQueryData,
        isMapQueryFetching,
      }: {
        mapQueryData: AdvancedMapAnalyticsMapDetail;
        isMapQueryFetching: boolean;
      }) =>
        useMapEditorInitialState({
          mapId: 'map1',
          mapQueryData,
          isMapQueryFetching,
          draftMapState: defaultDraftMapState,
          draftMapDescription: '',
          draftUpdatedAt: null,
          draftOpenedTitle: null,
          isLoaded: true,
          isSignedIn: true,
          setMapState,
          setBaselineFromHash,
          setMapDescriptionDraft,
          setIsInitialStateResolved,
          setDraftOpenedTitle: vi.fn(),
        }),
      {
        initialProps: {
          mapQueryData: cachedEmptyQueryData,
          isMapQueryFetching: true,
        },
      }
    );

    expect(setMapState).not.toHaveBeenCalled();

    rerender({
      mapQueryData: freshQueryData,
      isMapQueryFetching: false,
    });

    await waitFor(() => {
      expect(setMapState).toHaveBeenCalledWith(freshQueryData.lastSnapshot.config);
      expect(setMapDescriptionDraft).toHaveBeenCalledWith('Fresh description');
      expect(setIsInitialStateResolved).toHaveBeenCalledWith(true);
    });
    expect(setMapState).not.toHaveBeenCalledWith(titled(cachedEmptyQueryData.lastSnapshot.config, 'Cached map'));
  });
  // ---- R13 final fix

  it('opens the map under its title, not its last version’s name: a rename in the hub (I1)', async () => {
    const setMapState = vi.fn();
    const setBaselineFromHash = vi.fn();
    const mapQueryData = createMapQueryData({ title: 'Harta nouă' });
    const { useMapEditorInitialState } = await import('./use-map-editor-initial-state');

    renderHook(() =>
      useMapEditorInitialState({
        mapId: 'map1',
        mapQueryData,
        isMapQueryFetching: false,
        draftMapState: defaultDraftMapState,
        draftMapDescription: '',
        draftUpdatedAt: null,
        draftOpenedTitle: null,
        isLoaded: true,
        isSignedIn: true,
        setMapState,
        setBaselineFromHash,
        setMapDescriptionDraft: vi.fn(),
        setIsInitialStateResolved: vi.fn(),
        setDraftOpenedTitle: vi.fn(),
      })
    );

    const opened = { ...mapQueryData.lastSnapshot.config, mapName: 'Harta nouă' };
    // Opened and compared under the same name: clean.
    await waitFor(() => expect(setMapState).toHaveBeenCalledWith(opened));
    expect(setBaselineFromHash).toHaveBeenCalledWith(createComparableMapEditorHash(opened, ''));
  });

  it('resumes the tab’s draft under the map’s title too: the load itself writes the old name into it (I1)', async () => {
    const setMapState = vi.fn();
    const mapQueryData = createMapQueryData({ title: 'Harta nouă' });
    const draft = AdvancedMapAnalyticsUrlStateSchema.parse({ mapName: 'Server map', activeSeriesId: 'draft' });
    const { useMapEditorInitialState } = await import('./use-map-editor-initial-state');

    renderHook(() =>
      useMapEditorInitialState({
        mapId: 'map1',
        mapQueryData,
        isMapQueryFetching: false,
        draftMapState: draft,
        draftMapDescription: 'Draft description',
        draftUpdatedAt: '2026-03-01T12:00:00.000Z',
        draftOpenedTitle: null,
        isLoaded: true,
        isSignedIn: true,
        setMapState,
        setBaselineFromHash: vi.fn(),
        setMapDescriptionDraft: vi.fn(),
        setIsInitialStateResolved: vi.fn(),
        setDraftOpenedTitle: vi.fn(),
      })
    );

    await waitFor(() => expect(setMapState).toHaveBeenCalledWith({ ...draft, mapName: 'Harta nouă' }));
  });

  it('keeps the server’s „Untitled map” untitled (I1)', async () => {
    const setMapState = vi.fn();
    const config = AdvancedMapAnalyticsUrlStateSchema.parse({});
    const mapQueryData = createMapQueryData({ title: 'Untitled map' });
    mapQueryData.lastSnapshot = { ...mapQueryData.lastSnapshot, config };
    const { useMapEditorInitialState } = await import('./use-map-editor-initial-state');

    renderHook(() =>
      useMapEditorInitialState({
        mapId: 'map1',
        mapQueryData,
        isMapQueryFetching: false,
        draftMapState: defaultDraftMapState,
        draftMapDescription: '',
        draftUpdatedAt: null,
        draftOpenedTitle: null,
        isLoaded: true,
        isSignedIn: true,
        setMapState,
        setBaselineFromHash: vi.fn(),
        setMapDescriptionDraft: vi.fn(),
        setIsInitialStateResolved: vi.fn(),
        setDraftOpenedTitle: vi.fn(),
      })
    );

    await waitFor(() => expect(setMapState).toHaveBeenCalledWith(config));
  });

  it('resumes only from an automatic local version, never from the author’s own (I3)', async () => {
    const { useMapEditorInitialState } = await import('./use-map-editor-initial-state');

    renderHook(() =>
      useMapEditorInitialState({
        mapId: 'map1',
        mapQueryData: createMapQueryData(),
        isMapQueryFetching: false,
        draftMapState: defaultDraftMapState,
        draftMapDescription: '',
        draftUpdatedAt: null,
        draftOpenedTitle: null,
        isLoaded: true,
        isSignedIn: true,
        setMapState: vi.fn(),
        setBaselineFromHash: vi.fn(),
        setMapDescriptionDraft: vi.fn(),
        setIsInitialStateResolved: vi.fn(),
        setDraftOpenedTitle: vi.fn(),
      })
    );

    await waitFor(() => expect(getLatestLocalMapSnapshotMock).toHaveBeenCalledWith('map1', 'auto'));
  });
  // ---- R13 final fix, follow-up: a title typed and not saved survives a resume; one only opened takes the hub's

  /** One load of map1 with the given server title and resumable state; what it opened, and under which title. */
  async function load({
    title,
    draft,
    draftOpenedTitle = null,
    localSnapshot = null,
  }: {
    title: string;
    draft?: MapState;
    draftOpenedTitle?: string | null;
    localSnapshot?: Record<string, unknown> | null;
  }) {
    const setMapState = vi.fn();
    const setBaselineFromHash = vi.fn();
    const setDraftOpenedTitle = vi.fn();
    getLatestLocalMapSnapshotMock.mockResolvedValue(localSnapshot);
    const mapQueryData = createMapQueryData({ title });
    mapQueryData.lastSnapshot = { ...mapQueryData.lastSnapshot, config: AdvancedMapAnalyticsUrlStateSchema.parse({ mapName: 'A' }) };
    const { useMapEditorInitialState } = await import('./use-map-editor-initial-state');

    renderHook(() =>
      useMapEditorInitialState({
        mapId: 'map1',
        mapQueryData,
        isMapQueryFetching: false,
        draftMapState: draft ?? defaultDraftMapState,
        draftMapDescription: '',
        draftUpdatedAt: draft ? '2026-03-01T12:00:00.000Z' : null,
        draftOpenedTitle,
        isLoaded: true,
        isSignedIn: true,
        setMapState,
        setBaselineFromHash,
        setMapDescriptionDraft: vi.fn(),
        setIsInitialStateResolved: vi.fn(),
        setDraftOpenedTitle,
      })
    );

    await waitFor(() => expect(setMapState).toHaveBeenCalledTimes(1));
    return {
      opened: setMapState.mock.calls[0]?.[0] as MapState,
      openedTitle: setDraftOpenedTitle.mock.lastCall?.[0] as string,
      baseline: setBaselineFromHash.mock.calls[0]?.[0] as string,
      mapQueryData,
    };
  }

  it('keeps a title typed and not saved when it resumes the draft, and counts it as a change', async () => {
    const draft = AdvancedMapAnalyticsUrlStateSchema.parse({ mapName: 'Titlul scris', activeSeriesId: 'draft' });
    const { opened, openedTitle, baseline } = await load({ title: 'B', draft, draftOpenedTitle: 'B' });

    expect(opened).toEqual(draft);
    expect(openedTitle).toBe('B');
    expect(baseline).not.toBe(createComparableMapEditorHash(opened, ''));
  });

  it('keeps a title typed and not saved when it resumes an automatic version', async () => {
    const typed = AdvancedMapAnalyticsUrlStateSchema.parse({ mapName: 'Titlul scris', activeSeriesId: 'local' });
    const { opened } = await load({
      title: 'C',
      localSnapshot: {
        id: 1,
        mapId: 'map1',
        createdAt: '2026-03-01T11:00:00.000Z',
        updatedAt: '2026-03-01T11:00:00.000Z',
        source: 'auto',
        description: null,
        stateAtSave: 'private',
        mapState: typed,
        mapDescription: '',
        comparableHash: 'hash_local',
        openedTitle: 'B',
      },
    });

    expect(opened).toEqual(typed);
  });

  it('gives an untouched draft the newer title from the hub', async () => {
    const draft = AdvancedMapAnalyticsUrlStateSchema.parse({ mapName: 'Harta veche', activeSeriesId: 'draft' });
    const { opened } = await load({ title: 'Harta nouă', draft, draftOpenedTitle: 'Harta veche' });

    expect(opened).toEqual({ ...draft, mapName: 'Harta nouă' });
  });

  it('renamed A → B, opened, renamed B → C in the hub, reopened: shows C', async () => {
    // The saved version still says „A”; the hub renamed the map to „B”.
    const first = await load({ title: 'B' });
    expect(first.opened.mapName).toBe('B');
    expect(first.openedTitle).toBe('B');

    // The tab's draft is what the first load wrote; the hub then renamed the map to „C”.
    const second = await load({ title: 'C', draft: first.opened, draftOpenedTitle: first.openedTitle });
    expect(second.opened.mapName).toBe('C');
    expect(second.openedTitle).toBe('C');
  });
});
