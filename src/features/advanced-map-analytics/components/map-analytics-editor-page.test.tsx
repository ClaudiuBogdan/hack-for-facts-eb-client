import { act, fireEvent, render, screen, waitFor, within } from '@/test/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useEffect, useState, useSyncExternalStore, type ReactNode } from 'react';
import { toast } from 'sonner';
import { AdvancedMapAnalyticsUrlStateSchema, type AdvancedMapAnalyticsUrlState } from '@/schemas/advanced-map-analytics';
import { AdvancedMapAnalyticsApiError } from '@/features/advanced-map-analytics/api/advanced-map-analytics-api';
import { createComparableMapEditorHash } from '@/features/advanced-map-analytics/local-snapshots/map-editor-dirty-state';
import { consumeMapCloneHandoff } from '@/features/advanced-map-analytics/store/map-clone-handoff';
import { getResumeBarrier } from '@/features/maps-hub/utils/resume-barrier';
import { MapAnalyticsEditorPage } from './map-analytics-editor-page';

const useAuthMock = vi.fn();
const useMapQueryMock = vi.fn();
const useSaveSnapshotMutationMock = vi.fn();
const useMapLocalSnapshotsMock = vi.fn();
const useUploadedMapDatasetPublicGuardMock = vi.fn();
const getLatestLocalMapSnapshotMock = vi.fn();
const clearDraftMock = vi.fn();
const workspaceMock = vi.fn();
const workspaceMountMock = vi.fn();
const workspaceUnmountMock = vi.fn();
const navigateMock = vi.fn();
const useBlockerMock = vi.fn();
const updateMapDescriptionMock = vi.fn();
const updateMapMock = vi.fn();
const deleteMapMock = vi.fn();
const snapshotsQueryMock = vi.fn();
const fetchSnapshotMock = vi.fn();
const findPrivateSeriesInMapMock = vi.fn();
const mapEditorDraftByMapId = new Map<string, { mapDescription: string; updatedAt: string | null; openedTitle?: string | null }>();
const setOpenedTitleMock = vi.fn();

vi.mock('@/lib/auth', () => ({
  useAuth: () => useAuthMock(),
  useOptionalUser: () => ({ id: 'alice' }),
  AuthSignInButton: ({ children }: { children: ReactNode }) => <>{children}</>,
}));

vi.mock('@/features/advanced-map-analytics/hooks/use-advanced-map-analytics', () => ({
  useAdvancedMapAnalyticsMapQuery: (...args: unknown[]) => useMapQueryMock(...args),
  useSaveAdvancedMapAnalyticsSnapshotMutation: (...args: unknown[]) => useSaveSnapshotMutationMock(...args),
  useUpdateAdvancedMapAnalyticsMapMutation: () => ({ mutateAsync: updateMapMock, isPending: false }),
  useDeleteAdvancedMapAnalyticsMapMutation: () => ({ mutateAsync: deleteMapMock, isPending: false }),
  useAdvancedMapAnalyticsSnapshotsQuery: (...args: unknown[]) => snapshotsQueryMock(...args),
  fetchAdvancedMapAnalyticsSnapshotForRestore: (...args: unknown[]) => fetchSnapshotMock(...args),
}));

vi.mock('@/features/maps-hub/data/map-publish-check', () => ({
  findPrivateSeriesInMap: (...args: unknown[]) => findPrivateSeriesInMapMock(...args),
}));

vi.mock('@/features/advanced-map-analytics/hooks/use-map-local-snapshots', () => ({
  useMapLocalSnapshots: (...args: unknown[]) => useMapLocalSnapshotsMock(...args),
}));

vi.mock('@/features/advanced-map-analytics/hooks/use-uploaded-map-dataset-public-guard', () => ({
  useUploadedMapDatasetPublicGuard: (...args: unknown[]) => useUploadedMapDatasetPublicGuardMock(...args),
}));

vi.mock('@/features/advanced-map-analytics/local-snapshots/local-map-snapshots-db', () => ({
  getLatestLocalMapSnapshot: (...args: unknown[]) => getLatestLocalMapSnapshotMock(...args),
}));

vi.mock('@/features/advanced-map-analytics/store/map-editor-draft-store', () => ({
  useMapEditorDraftStore: (
    mapId: string,
    selector: (state: {
      mapDescription: string;
      updatedAt: string | null;
      openedTitle: string | null;
      updateMapDescription: (value: string) => void;
      setOpenedTitle: (title: string) => void;
      clearDraft: () => void;
    }) => unknown
  ) => {
    if (!mapEditorDraftByMapId.has(mapId)) {
      mapEditorDraftByMapId.set(mapId, { mapDescription: '', updatedAt: null });
    }

    const draftState = mapEditorDraftByMapId.get(mapId)!;
    return selector({
      mapDescription: draftState.mapDescription,
      updatedAt: draftState.updatedAt,
      openedTitle: draftState.openedTitle ?? null,
      updateMapDescription: (value: string) => updateMapDescriptionMock(mapId, value),
      setOpenedTitle: setOpenedTitleMock,
      clearDraft: () => clearDraftMock(mapId),
    });
  },
}));

vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => navigateMock,
  useBlocker: (...args: unknown[]) => useBlockerMock(...args),
  Link: ({
    children,
    to,
    params,
    search,
    ...rest
  }: { children: ReactNode; to: string; params?: Record<string, string>; search?: Record<string, string> } & Record<string, unknown>) => {
    const path = Object.entries(params ?? {}).reduce((href, [key, value]) => href.replace(`$${key}`, value), to);
    const query = new URLSearchParams(search).toString();
    return (
      <a href={query ? `${path}?${query}` : path} {...rest}>
        {children}
      </a>
    );
  },
  useCanGoBack: () => false,
}));

vi.mock('./map-analytics-workspace', () => ({
  MapAnalyticsWorkspace: (props: { bar?: ReactNode; setMapState: (updater: (previous: MapState) => MapState) => void }) => {
    workspaceMock(props);
    // Stands for the workspace's own state, such as an open delete confirmation or a pending undo.
    const [hasPendingConfirmation, setHasPendingConfirmation] = useState(false);
    useEffect(() => {
      workspaceMountMock();
      return () => workspaceUnmountMock();
    }, []);
    return (
      <div data-testid="map-workspace">
        {props.bar}
        <button type="button" onClick={() => setHasPendingConfirmation(true)}>
          Open pending confirmation
        </button>
        {/* Commits what is typed on blur, as the panel's title and group-name fields do. */}
        <input
          aria-label="A field in the panel"
          onBlur={(event) => {
            const mapName = event.currentTarget.value;
            if (mapName) props.setMapState((previous) => ({ ...previous, mapName }));
          }}
        />
        {hasPendingConfirmation ? <div role="alertdialog" aria-label="Pending confirmation" /> : null}
      </div>
    );
  },
}));

type MapState = AdvancedMapAnalyticsUrlState;
type WorkspaceProps = { setMapState: (updater: MapState | ((previous: MapState) => MapState)) => void };
const lastWorkspaceProps = () => workspaceMock.mock.lastCall?.[0] as WorkspaceProps;

/** The editor's draft store in small: it runs an updater at once, as zustand does. */
function createStore(initial: MapState) {
  let state = initial;
  const listeners = new Set<() => void>();
  return {
    get: () => state,
    set: vi.fn((updater: MapState | ((previous: MapState) => MapState)) => {
      state = typeof updater === 'function' ? updater(state) : updater;
      for (const listener of listeners) listener();
    }),
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

function StatefulPage({ store, mapId = 'map1' }: { store: ReturnType<typeof createStore>; mapId?: string }) {
  const mapState = useSyncExternalStore(store.subscribe, store.get, store.get);
  return <MapAnalyticsEditorPage mapId={mapId} mapState={mapState} setMapState={store.set} />;
}

const TWO_SERIES = AdvancedMapAnalyticsUrlStateSchema.parse({
  mapName: 'Metro',
  series: [
    { type: 'geojson-dataset-series', id: 's1', datasetKey: 'annualPopulation', year: 2024, enabled: true },
    { type: 'geojson-dataset-series', id: 's2', datasetKey: 'insPop2021', enabled: true },
  ],
});
const toggleSecond = (state: MapState): MapState => ({ ...state, series: state.series.map((item) => (item.id === 's2' ? { ...item, enabled: !item.enabled } : item)) });
const enabledOfSecond = (state: MapState) => state.series.find((item) => item.id === 's2')?.enabled;

function mapData(overrides: Record<string, unknown> = {}) {
  return {
    id: 'map1',
    publicId: null,
    title: 'Metro',
    description: null,
    state: 'private',
    lastSnapshotId: 's9',
    lastSnapshot: { snapshotId: 's9', config: TWO_SERIES },
    ...overrides,
  };
}

function localSnapshots(overrides: Record<string, unknown> = {}) {
  return {
    snapshots: [],
    isLoading: false,
    isDirty: false,
    createManualSnapshot: vi.fn(),
    restoreSnapshot: vi.fn(),
    deleteSnapshot: vi.fn(),
    clearSnapshots: vi.fn(),
    markCurrentAsSaved: vi.fn(),
    setBaselineFromHash: vi.fn(),
    refreshSnapshots: vi.fn().mockResolvedValue(undefined),
    ...overrides,
  };
}

async function openMenu() {
  fireEvent.keyDown(screen.getByRole('button', { name: 'More actions' }), { key: 'Enter' });
  return screen.findByRole('menu');
}

async function chooseMenuItem(name: string) {
  fireEvent.click(within(await openMenu()).getByRole('menuitem', { name }));
}

function createGroupedSeriesData(seriesId = 'series_1') {
  return {
    manifest: {
      generated_at: '2026-03-01T10:00:00.000Z',
      format: 'wide_matrix_v1' as const,
      granularity: 'UAT' as const,
      series: [
        {
          series_id: seriesId,
          unit: 'RON',
          defined_value_count: 1,
        },
      ],
    },
    payload: {
      mime: 'text/csv' as const,
      compression: 'none' as const,
      data: `siruta_code,${seriesId}\n1001,10`,
    },
    warnings: [],
  };
}

function createDeferredPromise<T>() {
  let resolve: (value: T) => void = () => {};
  const promise = new Promise<T>((resolvePromise) => {
    resolve = resolvePromise;
  });

  return { promise, resolve };
}

describe('MapAnalyticsEditorPage', () => {
  beforeEach(() => {
    useAuthMock.mockReset();
    useMapQueryMock.mockReset();
    useSaveSnapshotMutationMock.mockReset();
    useMapLocalSnapshotsMock.mockReset();
    useUploadedMapDatasetPublicGuardMock.mockReset();
    useUploadedMapDatasetPublicGuardMock.mockReturnValue({
      privateDatasetTitles: [],
      blockingMessage: null,
      isChecking: false,
    });
    getLatestLocalMapSnapshotMock.mockReset();
    window.localStorage.clear();
    clearDraftMock.mockReset();
    setOpenedTitleMock.mockReset();
    workspaceMock.mockReset();
    workspaceMountMock.mockReset();
    workspaceUnmountMock.mockReset();
    updateMapMock.mockReset();
    deleteMapMock.mockReset();
    fetchSnapshotMock.mockReset();
    findPrivateSeriesInMapMock.mockReset();
    snapshotsQueryMock.mockReset();
    snapshotsQueryMock.mockReturnValue({
      isPending: false,
      isError: false,
      data: { snapshots: [], page: 1, pageSize: 20, total: 0, hasNextPage: false },
    });
    navigateMock.mockReset();
    useBlockerMock.mockReset();
    useBlockerMock.mockReturnValue({ status: 'idle', reset: vi.fn(), proceed: vi.fn() });
    updateMapDescriptionMock.mockReset();
    mapEditorDraftByMapId.clear();
    mapEditorDraftByMapId.set('map1', { mapDescription: '', updatedAt: null });
    updateMapDescriptionMock.mockImplementation((mapId: string, value: string) => {
      const draftState = mapEditorDraftByMapId.get(mapId);
      if (!draftState) {
        return;
      }

      draftState.mapDescription = value;
      draftState.updatedAt = new Date().toISOString();
    });
    window.history.replaceState(null, '', '/maps/editor/map1');

    useSaveSnapshotMutationMock.mockReturnValue({
      mutateAsync: vi.fn(),
      isPending: false,
    });
    useMapLocalSnapshotsMock.mockReturnValue({
      snapshots: [],
      isLoading: false,
      isDirty: false,
      createManualSnapshot: vi.fn(),
      restoreSnapshot: vi.fn(),
      deleteSnapshot: vi.fn(),
      clearSnapshots: vi.fn(),
      markCurrentAsSaved: vi.fn(),
      setBaselineFromHash: vi.fn(),
    });
    getLatestLocalMapSnapshotMock.mockResolvedValue(null);
  });

  it('hydrates map state from API snapshot when map search is absent', async () => {
    const setMapState = vi.fn();
    const lastSnapshotConfig = AdvancedMapAnalyticsUrlStateSchema.parse({ mapName: 'Hydrated map' });
    const groupedSeriesData = createGroupedSeriesData();

    useAuthMock.mockReturnValue({ isLoaded: true, isSignedIn: true });
    useMapQueryMock.mockReturnValue({
      isLoading: false,
      error: null,
      data: {
        publicId: 'public_abc123',
        title: 'Hydrated map',
        description: '## Saved map description',
        state: 'private',
        groupedSeriesData,
        lastSnapshot: {
          config: lastSnapshotConfig,
        },
      },
    });

    render(
      <MapAnalyticsEditorPage
        mapId="map1"
        mapState={AdvancedMapAnalyticsUrlStateSchema.parse({})}
        setMapState={setMapState}
      />
    );

    await waitFor(() => {
      expect(setMapState).toHaveBeenCalledWith(lastSnapshotConfig);
    });

    expect(screen.getByTestId('map-workspace')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to Maps' })).toBeInTheDocument();
    expect(workspaceMock).toHaveBeenCalledWith(
      expect.objectContaining({
        mapDescription: '## Saved map description',
        bundledGroupedSeriesData: groupedSeriesData,
        bundledRemoteBaseSeriesHash: expect.any(String),
        // On a phone the map comes first; its controls open with a tap.
        mobileControlsDefaultCollapsed: true,
      })
    );
    // „Setări hartă” is gone: the panel's gear has nothing to open.
    expect(workspaceMock.mock.lastCall?.[0]).not.toHaveProperty('onOpenOwnerConfig');
  });

  it('shows sign-in gate when unauthenticated', async () => {
    useAuthMock.mockReturnValue({ isLoaded: true, isSignedIn: false });
    useMapQueryMock.mockReturnValue({ isLoading: false, error: null, data: null });

    render(
      <MapAnalyticsEditorPage
        mapId="map1"
        mapState={AdvancedMapAnalyticsUrlStateSchema.parse({})}
        setMapState={vi.fn()}
      />
    );

    expect(screen.getByRole('heading', { level: 1, name: 'Sign in to open this map' })).toBeInTheDocument();
    expect(document.querySelector('[data-character="key"]')).not.toBeNull();
    expect(screen.getByRole('button', { name: 'Sign in' })).toBeInTheDocument();
  });

  it.each([404, 403])('shows a map that is unknown or not the reader’s (%s) as the site’s 404', async (status) => {
    useAuthMock.mockReturnValue({ isLoaded: true, isSignedIn: true });
    useMapQueryMock.mockReturnValue({
      isLoading: false,
      data: null,
      error: Object.assign(new Error('Map not found'), { status }),
      refetch: vi.fn(),
    });

    render(
      <MapAnalyticsEditorPage
        mapId="ama_doesnotexist"
        mapState={AdvancedMapAnalyticsUrlStateSchema.parse({})}
        setMapState={vi.fn()}
      />
    );

    expect(screen.getByRole('heading', { level: 1, name: "This map isn't among your maps" })).toBeInTheDocument();
    expect(screen.getByText('404')).toBeInTheDocument();
    expect(document.querySelector('[data-character="search"]')).not.toBeNull();
    expect(screen.queryByText('Map not found')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Go to Maps' })).toHaveAttribute('href', '/maps/editor?lang=en');
  });

  it('shows a failed read as the torn page, without the API message, and retries the read', async () => {
    const refetch = vi.fn();
    useAuthMock.mockReturnValue({ isLoaded: true, isSignedIn: true });
    useMapQueryMock.mockReturnValue({
      isLoading: false,
      data: null,
      error: new Error('Owner map detail response missing grouped-series bundled data.'),
      refetch,
    });

    render(
      <MapAnalyticsEditorPage
        mapId="map1"
        mapState={AdvancedMapAnalyticsUrlStateSchema.parse({})}
        setMapState={vi.fn()}
      />
    );

    expect(screen.getByRole('heading', { level: 1, name: "We couldn't load the map" })).toBeInTheDocument();
    expect(document.querySelector('[data-character="torn"]')).not.toBeNull();
    expect(
      screen.queryByText('Owner map detail response missing grouped-series bundled data.')
    ).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(refetch).toHaveBeenCalledTimes(1);
  });

  it('resolves with server snapshot when no newer draft timestamp exists', async () => {
    const setMapState = vi.fn();
    const providedMapState = AdvancedMapAnalyticsUrlStateSchema.parse({
      mapName: 'Provided map state',
      activeView: 'table',
    });
    const lastSnapshotConfig = AdvancedMapAnalyticsUrlStateSchema.parse({ mapName: 'Hydrated map' });
    window.history.replaceState(
      null,
      '',
      '/maps/editor/map1?mapName=Provided%20map%20state&activeView=table'
    );

    useAuthMock.mockReturnValue({ isLoaded: true, isSignedIn: true, user: { id: 'alice' } });
    useMapQueryMock.mockReturnValue({
      isLoading: false,
      error: null,
      data: {
        publicId: null,
        title: 'Hydrated map',
        description: null,
        state: 'private',
        lastSnapshot: {
          config: lastSnapshotConfig,
        },
      },
    });

    render(<MapAnalyticsEditorPage mapId="map1" mapState={providedMapState} setMapState={setMapState} />);

    await waitFor(() => {
      expect(setMapState).toHaveBeenCalledWith(lastSnapshotConfig);
    });
    expect(getLatestLocalMapSnapshotMock).toHaveBeenCalledWith(JSON.stringify(['alice', 'map1']), 'auto');
  });

  it('sets baseline from server snapshot when URL state differs only in ignored fields', async () => {
    const setBaselineFromHash = vi.fn();
    const serverSnapshotConfig = AdvancedMapAnalyticsUrlStateSchema.parse({
      mapName: 'Snapshot map',
      activeView: 'analytics',
      mapCenter: [46.05086, 25.01306],
      mapZoom: 7.4,
    });
    const urlMapState = AdvancedMapAnalyticsUrlStateSchema.parse({
      mapName: 'Snapshot map',
      activeView: 'map',
      mapCenter: [46.04797, 25.0089],
      mapZoom: 7.4,
    });
    const serverDescription = 'Server description';
    const expectedServerBaselineHash = createComparableMapEditorHash(
      serverSnapshotConfig,
      serverDescription
    );

    useMapLocalSnapshotsMock.mockReturnValue({
      snapshots: [],
      isLoading: false,
      isDirty: false,
      createManualSnapshot: vi.fn(),
      restoreSnapshot: vi.fn(),
      deleteSnapshot: vi.fn(),
      clearSnapshots: vi.fn(),
      markCurrentAsSaved: vi.fn(),
      setBaselineFromHash,
    });
    useAuthMock.mockReturnValue({ isLoaded: true, isSignedIn: true });
    useMapQueryMock.mockReturnValue({
      isLoading: false,
      error: null,
      data: {
        publicId: null,
        title: 'Snapshot map',
        description: serverDescription,
        state: 'private',
        lastSnapshot: {
          createdAt: '2026-03-03T10:05:00.000Z',
          config: serverSnapshotConfig,
        },
      },
    });
    window.history.replaceState(
      null,
      '',
      '/maps/editor/map1?mapName=Snapshot%20map&activeView=map&mapCenter=%5B46.04797%2C25.0089%5D&mapZoom=7.4'
    );

    render(<MapAnalyticsEditorPage mapId="map1" mapState={urlMapState} setMapState={vi.fn()} />);

    await waitFor(() => {
      expect(setBaselineFromHash).toHaveBeenCalledWith(expectedServerBaselineHash);
    });
    expect(screen.getByText('Saved')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Save' })).toBeNull();
  });

  it('rehydrates when map id changes', async () => {
    const setMapState = vi.fn();
    const firstSnapshotConfig = AdvancedMapAnalyticsUrlStateSchema.parse({ mapName: 'Map one snapshot' });
    const secondSnapshotConfig = AdvancedMapAnalyticsUrlStateSchema.parse({ mapName: 'Map two snapshot' });

    useAuthMock.mockReturnValue({ isLoaded: true, isSignedIn: true });
    useMapQueryMock.mockImplementation((mapId: string) => ({
      isLoading: false,
      error: null,
      data: {
        publicId: null,
        title: mapId === 'map1' ? 'Map one snapshot' : 'Map two snapshot',
        description: null,
        state: 'private',
        lastSnapshot: {
          config: mapId === 'map1' ? firstSnapshotConfig : secondSnapshotConfig,
        },
      },
    }));

    const { rerender } = render(
      <MapAnalyticsEditorPage
        mapId="map1"
        mapState={AdvancedMapAnalyticsUrlStateSchema.parse({})}
        setMapState={setMapState}
      />
    );

    await waitFor(() => {
      expect(setMapState).toHaveBeenNthCalledWith(1, firstSnapshotConfig);
    });

    window.history.replaceState(null, '', '/maps/editor/map2');
    rerender(
      <MapAnalyticsEditorPage
        mapId="map2"
        mapState={AdvancedMapAnalyticsUrlStateSchema.parse({})}
        setMapState={setMapState}
      />
    );

    await waitFor(() => {
      expect(setMapState).toHaveBeenNthCalledWith(2, secondSnapshotConfig);
    });
  });

  it('mounts a fresh workspace for another map, so nothing pending carries over', async () => {
    useAuthMock.mockReturnValue({ isLoaded: true, isSignedIn: true });
    useMapQueryMock.mockImplementation((mapId: string) => ({
      isLoading: false,
      error: null,
      data: {
        publicId: null,
        title: mapId === 'map1' ? 'Map one' : 'Map two',
        description: null,
        state: 'private',
        lastSnapshot: {
          config: AdvancedMapAnalyticsUrlStateSchema.parse({ mapName: mapId }),
        },
      },
    }));

    const { rerender } = render(
      <MapAnalyticsEditorPage mapId="map1" mapState={AdvancedMapAnalyticsUrlStateSchema.parse({})} setMapState={vi.fn()} />
    );
    fireEvent.click(await screen.findByRole('button', { name: 'Open pending confirmation' }));
    expect(screen.getByRole('alertdialog', { name: 'Pending confirmation' })).toBeInTheDocument();
    expect(workspaceMountMock).toHaveBeenCalledTimes(1);

    window.history.replaceState(null, '', '/maps/editor/map2');
    rerender(
      <MapAnalyticsEditorPage mapId="map2" mapState={AdvancedMapAnalyticsUrlStateSchema.parse({})} setMapState={vi.fn()} />
    );

    // The first map's workspace goes (Astra A5: the page waits for the second map's state before it shows one).
    await waitFor(() => {
      expect(workspaceUnmountMock).toHaveBeenCalled();
    });
    expect(await screen.findByTestId('map-workspace')).toBeInTheDocument();
    expect(screen.queryByRole('alertdialog', { name: 'Pending confirmation' })).not.toBeInTheDocument();
  });

  it('loads latest local snapshot when URL state is absent and local is newer than server', async () => {
    const setMapState = vi.fn();
    const localMapState = AdvancedMapAnalyticsUrlStateSchema.parse({ mapName: 'Local draft' });
    const serverMapState = AdvancedMapAnalyticsUrlStateSchema.parse({ mapName: 'Map one' });
    useAuthMock.mockReturnValue({ isLoaded: true, isSignedIn: true });
    useMapQueryMock.mockReturnValue({
      isLoading: false,
      error: null,
      data: {
        publicId: null,
        title: 'Map one',
        description: 'Server description',
        state: 'private',
        lastSnapshot: {
          createdAt: '2026-03-03T10:00:00.000Z',
          config: serverMapState,
        },
      },
    });
    useMapLocalSnapshotsMock.mockReturnValue({
      snapshots: [{ id: 1 }],
      isLoading: false,
      isDirty: true,
      createManualSnapshot: vi.fn(),
      restoreSnapshot: vi.fn(),
      deleteSnapshot: vi.fn(),
      clearSnapshots: vi.fn(),
      markCurrentAsSaved: vi.fn(),
      setBaselineFromHash: vi.fn(),
    });
    getLatestLocalMapSnapshotMock.mockResolvedValue({
      id: 123,
      mapId: 'map1',
      createdAt: '2026-03-03T10:05:00.000Z',
      updatedAt: '2026-03-03T10:05:00.000Z',
      source: 'auto',
      description: null,
      stateAtSave: 'private',
      mapState: localMapState,
      mapDescription: 'Local description',
      comparableHash: 'hash_local',
    });

    render(
      <MapAnalyticsEditorPage
        mapId="map1"
        mapState={AdvancedMapAnalyticsUrlStateSchema.parse({})}
        setMapState={setMapState}
      />
    );

    await waitFor(() => {
      // Under the map's title, as every state the editor opens.
      expect(setMapState).toHaveBeenCalledWith({ ...localMapState, mapName: 'Map one' });
    });
    await waitFor(() => {
      expect(workspaceMock).toHaveBeenCalledWith(
        expect.objectContaining({
          mapDescription: 'Local description',
        })
      );
    });
    expect(await screen.findByRole('button', { name: 'Save' })).toBeInTheDocument();
  });

  it('loads server snapshot when URL state is absent and server is newer or equal', async () => {
    const setMapState = vi.fn();
    const localMapState = AdvancedMapAnalyticsUrlStateSchema.parse({ mapName: 'Local draft' });
    const serverMapState = AdvancedMapAnalyticsUrlStateSchema.parse({ mapName: 'Map one' });
    useAuthMock.mockReturnValue({ isLoaded: true, isSignedIn: true });
    useMapQueryMock.mockReturnValue({
      isLoading: false,
      error: null,
      data: {
        publicId: null,
        title: 'Map one',
        description: 'Server description',
        state: 'private',
        lastSnapshot: {
          createdAt: '2026-03-03T10:05:00.000Z',
          config: serverMapState,
        },
      },
    });
    getLatestLocalMapSnapshotMock.mockResolvedValue({
      id: 123,
      mapId: 'map1',
      createdAt: '2026-03-03T10:00:00.000Z',
      updatedAt: '2026-03-03T10:00:00.000Z',
      source: 'auto',
      description: null,
      stateAtSave: 'private',
      mapState: localMapState,
      mapDescription: 'Local description',
      comparableHash: 'hash_local',
    });

    render(
      <MapAnalyticsEditorPage
        mapId="map1"
        mapState={AdvancedMapAnalyticsUrlStateSchema.parse({})}
        setMapState={setMapState}
      />
    );

    await waitFor(() => {
      expect(setMapState).toHaveBeenCalledWith(serverMapState);
    });
    expect(workspaceMock).toHaveBeenCalledWith(
      expect.objectContaining({
        mapDescription: 'Server description',
      })
    );
  });

  it('keeps pending changes hidden until startup resolution completes', async () => {
    const setMapState = vi.fn();
    const deferredLocalSnapshot = createDeferredPromise<null>();
    useAuthMock.mockReturnValue({ isLoaded: true, isSignedIn: true });
    useMapQueryMock.mockReturnValue({
      isLoading: false,
      error: null,
      data: {
        publicId: null,
        title: 'Map one',
        description: null,
        state: 'private',
        lastSnapshot: {
          createdAt: '2026-03-03T10:00:00.000Z',
          config: AdvancedMapAnalyticsUrlStateSchema.parse({ mapName: 'Server snapshot' }),
        },
      },
    });
    useMapLocalSnapshotsMock.mockReturnValue({
      snapshots: [{ id: 1 }],
      isLoading: false,
      isDirty: true,
      createManualSnapshot: vi.fn(),
      restoreSnapshot: vi.fn(),
      deleteSnapshot: vi.fn(),
      clearSnapshots: vi.fn(),
      markCurrentAsSaved: vi.fn(),
      setBaselineFromHash: vi.fn(),
    });
    getLatestLocalMapSnapshotMock.mockReturnValue(deferredLocalSnapshot.promise);

    render(
      <MapAnalyticsEditorPage
        mapId="map1"
        mapState={AdvancedMapAnalyticsUrlStateSchema.parse({})}
        setMapState={setMapState}
      />
    );

    expect(screen.queryByRole('button', { name: 'Save' })).toBeNull();
    expect(useMapLocalSnapshotsMock).toHaveBeenCalledWith(
      expect.objectContaining({
        isBaselineReady: false,
      })
    );

    deferredLocalSnapshot.resolve(null);

    await waitFor(() => {
      expect(useMapLocalSnapshotsMock).toHaveBeenCalledWith(
        expect.objectContaining({
          isBaselineReady: true,
        })
      );
    });
    expect(await screen.findByRole('button', { name: 'Save' })).toBeInTheDocument();
  });

  it('„Delete the map” confirms, then deletes and leaves for the list', async () => {
    useAuthMock.mockReturnValue({ isLoaded: true, isSignedIn: true });
    useMapQueryMock.mockReturnValue({ isLoading: false, error: null, data: mapData() });
    useMapLocalSnapshotsMock.mockReturnValue(localSnapshots({ isDirty: true }));
    deleteMapMock.mockResolvedValue(undefined);

    render(<MapAnalyticsEditorPage mapId="map1" mapState={TWO_SERIES} setMapState={vi.fn()} />);
    await screen.findByTestId('map-workspace');
    const blockerOptions = useBlockerMock.mock.calls[0]?.[0] as {
      shouldBlockFn: (args: { current: { pathname: string }; next: { pathname: string } }) => Promise<boolean>;
    };

    await chooseMenuItem('Delete the map');
    const confirm = await screen.findByRole('alertdialog');
    expect(within(confirm).getByText('Delete the map?')).toBeInTheDocument();
    expect(within(confirm).getByText('“Metro” goes, with all its versions. Your data series stay.')).toBeInTheDocument();
    expect(deleteMapMock).not.toHaveBeenCalled();

    fireEvent.click(within(confirm).getByRole('button', { name: 'Delete the map' }));

    await waitFor(() => expect(deleteMapMock).toHaveBeenCalledWith({ mapId: 'map1' }));
    // The tests' Lingui reads English.
    await waitFor(() => expect(navigateMock).toHaveBeenCalledWith({ to: '/maps/editor', search: { lang: 'en' }, replace: true }));
    // Gone from the list: the leave asks nothing about its changes.
    await expect(blockerOptions.shouldBlockFn({ current: { pathname: '/maps/editor/map1' }, next: { pathname: '/maps/editor' } })).resolves.toBe(false);
  });

  it('a delete the server refuses keeps the map open, and says so', async () => {
    const toastErrorSpy = vi.spyOn(toast, 'error').mockImplementation(() => 'toast');
    useAuthMock.mockReturnValue({ isLoaded: true, isSignedIn: true });
    useMapQueryMock.mockReturnValue({ isLoading: false, error: null, data: mapData() });
    useMapLocalSnapshotsMock.mockReturnValue(localSnapshots());
    deleteMapMock.mockRejectedValue(new Error('Internal'));

    render(<MapAnalyticsEditorPage mapId="map1" mapState={TWO_SERIES} setMapState={vi.fn()} />);
    await screen.findByTestId('map-workspace');
    await chooseMenuItem('Delete the map');
    fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Delete the map' }));

    await waitFor(() => expect(toastErrorSpy).toHaveBeenCalledWith('The map “Metro” wasn\'t deleted. Try again.'));
    expect(navigateMock).not.toHaveBeenCalled();
    toastErrorSpy.mockRestore();
  });

  it('the bar leads back to Maps, shows who sees the map and opens the public map, from the saved map', async () => {
    useAuthMock.mockReturnValue({ isLoaded: true, isSignedIn: true });
    useMapQueryMock.mockReturnValue({ isLoading: false, error: null, data: mapData({ publicId: 'Xk3pQm81Ra', state: 'public' }) });
    useMapLocalSnapshotsMock.mockReturnValue(localSnapshots());

    render(<MapAnalyticsEditorPage mapId="map1" mapState={TWO_SERIES} setMapState={vi.fn()} />);
    await screen.findByTestId('map-workspace');

    expect(screen.getByRole('link', { name: 'Back to Maps' })).toHaveAttribute('href', '/maps/editor?lang=en');
    expect(screen.getByRole('heading', { level: 1, name: 'Metro' })).toBeInTheDocument();
    expect(screen.getByText('Public')).toBeInTheDocument();
    const publicMap = screen.getByRole('link', { name: 'Open the public map “Metro”' });
    expect(publicMap).toHaveAttribute('href', '/maps/public/Xk3pQm81Ra?lang=en');
    expect(publicMap).toHaveAttribute('target', '_blank');
    expect(publicMap).toHaveAttribute('rel', 'noopener');
    // The link to copy opens in the author's language too.
    fireEvent.click(within(screen.getByRole('heading', { level: 1 })).getByRole('button', { name: 'Metro' }));
    expect(await screen.findByLabelText('The public link')).toHaveValue(`${window.location.origin}/maps/public/Xk3pQm81Ra?lang=en`);
    // „Toate seriile tale de date” no longer sits under the map's series (R13, Task 12).
    expect(workspaceMock.mock.lastCall?.[0]).not.toHaveProperty('seriesFooter');
  });

  it('has no public-map button while the saved map is private', async () => {
    useAuthMock.mockReturnValue({ isLoaded: true, isSignedIn: true });
    useMapQueryMock.mockReturnValue({ isLoading: false, error: null, data: mapData({ publicId: 'Xk3pQm81Ra', state: 'private' }) });
    useMapLocalSnapshotsMock.mockReturnValue(localSnapshots());

    render(<MapAnalyticsEditorPage mapId="map1" mapState={TWO_SERIES} setMapState={vi.fn()} />);
    await screen.findByTestId('map-workspace');

    expect(screen.queryByRole('link', { name: /public map/ })).toBeNull();
  });

  it('undo after a series toggle restores it and redo re-applies it, from the bar and the keyboard', async () => {
    useAuthMock.mockReturnValue({ isLoaded: true, isSignedIn: true });
    useMapQueryMock.mockReturnValue({ isLoading: false, error: null, data: mapData() });
    useMapLocalSnapshotsMock.mockReturnValue(localSnapshots());
    const store = createStore(TWO_SERIES);

    render(<StatefulPage store={store} />);
    await waitFor(() => expect(store.set).toHaveBeenCalled());
    const undo = screen.getByRole('button', { name: 'Undo the last change' });
    expect(undo).toBeDisabled();

    act(() => lastWorkspaceProps().setMapState(toggleSecond));
    expect(enabledOfSecond(store.get())).toBe(false);

    fireEvent.click(undo);
    expect(enabledOfSecond(store.get())).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Redo' }));
    expect(enabledOfSecond(store.get())).toBe(false);

    fireEvent.keyDown(document.body, { key: 'z', ctrlKey: true });
    expect(enabledOfSecond(store.get())).toBe(true);
    fireEvent.keyDown(document.body, { key: 'z', ctrlKey: true, shiftKey: true });
    expect(enabledOfSecond(store.get())).toBe(false);
  });

  it('Ctrl+Z in a text field does not undo the map', async () => {
    useAuthMock.mockReturnValue({ isLoaded: true, isSignedIn: true });
    useMapQueryMock.mockReturnValue({ isLoading: false, error: null, data: mapData() });
    useMapLocalSnapshotsMock.mockReturnValue(localSnapshots());
    const store = createStore(TWO_SERIES);

    render(<StatefulPage store={store} />);
    await waitFor(() => expect(store.set).toHaveBeenCalled());
    act(() => lastWorkspaceProps().setMapState(toggleSecond));

    const field = screen.getByRole('textbox', { name: 'A field in the panel' });
    field.focus();
    fireEvent.keyDown(field, { key: 'z', ctrlKey: true });
    expect(enabledOfSecond(store.get())).toBe(false);
  });

  it('Detalii edits the title live, and the title is one undo step', async () => {
    useAuthMock.mockReturnValue({ isLoaded: true, isSignedIn: true });
    useMapQueryMock.mockReturnValue({ isLoading: false, error: null, data: mapData() });
    useMapLocalSnapshotsMock.mockReturnValue(localSnapshots());
    const store = createStore(TWO_SERIES);

    render(<StatefulPage store={store} />);
    await waitFor(() => expect(store.set).toHaveBeenCalled());
    fireEvent.click(within(screen.getByRole('heading', { level: 1 })).getByRole('button', { name: 'Metro' }));
    const sheet = await screen.findByRole('dialog', { name: 'Details' });

    const title = within(sheet).getByRole('textbox', { name: 'Title' });
    fireEvent.focus(title);
    fireEvent.change(title, { target: { value: 'Metro 2' } });
    fireEvent.change(title, { target: { value: 'Metro 2026' } });
    expect(store.get().mapName).toBe('Metro 2026');
    // The bar behind the sheet already reads it (hidden from the reader while the sheet is open).
    expect(screen.getByRole('heading', { level: 1, name: 'Metro 2026', hidden: true })).toBeInTheDocument();

    fireEvent.change(within(sheet).getByRole('textbox', { name: 'Description' }), { target: { value: 'Per inhabitant.' } });
    expect(updateMapDescriptionMock).toHaveBeenCalledWith('map1', 'Per inhabitant.');

    fireEvent.click(within(sheet).getByRole('button', { name: 'All done' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Details' })).toBeNull());
    fireEvent.click(screen.getByRole('button', { name: 'Undo the last change' }));
    expect(store.get().mapName).toBe('Metro');
  });

  it('a refused publish shows the sentence naming the private series, not the API message', async () => {
    const toastErrorSpy = vi.spyOn(toast, 'error').mockImplementation(() => 'toast');
    useAuthMock.mockReturnValue({ isLoaded: true, isSignedIn: true });
    useMapQueryMock.mockReturnValue({ isLoading: false, error: null, data: mapData() });
    useMapLocalSnapshotsMock.mockReturnValue(localSnapshots());
    updateMapMock.mockRejectedValue(new AdvancedMapAnalyticsApiError('Public maps cannot use private datasets', 400, undefined, undefined, 'InvalidInputError'));
    findPrivateSeriesInMapMock.mockResolvedValue([{ id: 'd1', title: 'Asistență' }]);

    render(<MapAnalyticsEditorPage mapId="map1" mapState={TWO_SERIES} setMapState={vi.fn()} />);
    await screen.findByTestId('map-workspace');
    fireEvent.click(within(screen.getByRole('heading', { level: 1 })).getByRole('button'));
    const sheet = await screen.findByRole('dialog', { name: 'Details' });
    expect(within(sheet).getByRole('radio', { name: /Private/ })).toBeChecked();
    fireEvent.click(within(sheet).getByRole('radio', { name: /Public/ }));

    await waitFor(() =>
      expect(toastErrorSpy).toHaveBeenCalledWith(
        "The map can't be public: the series “Asistență” is private. Make it unlisted or public, then publish the map.",
        expect.anything()
      )
    );
    expect(updateMapMock).toHaveBeenCalledWith({ mapId: 'map1', state: 'public' });
    expect(findPrivateSeriesInMapMock).toHaveBeenCalledWith({ mapId: 'map1', lastSnapshotId: 's9' });
    expect(toastErrorSpy).not.toHaveBeenCalledWith('Public maps cannot use private datasets');
    // Still private, as the server has it.
    expect(within(sheet).getByRole('radio', { name: /Private/ })).toBeChecked();
    toastErrorSpy.mockRestore();
  });

  it('an account that may not publish is told so', async () => {
    const toastErrorSpy = vi.spyOn(toast, 'error').mockImplementation(() => 'toast');
    useAuthMock.mockReturnValue({ isLoaded: true, isSignedIn: true });
    useMapQueryMock.mockReturnValue({ isLoading: false, error: null, data: mapData() });
    useMapLocalSnapshotsMock.mockReturnValue(localSnapshots());
    updateMapMock.mockRejectedValue(new AdvancedMapAnalyticsApiError('Forbidden', 403, undefined, undefined, 'ForbiddenError'));

    render(<MapAnalyticsEditorPage mapId="map1" mapState={TWO_SERIES} setMapState={vi.fn()} />);
    await screen.findByTestId('map-workspace');
    fireEvent.click(within(screen.getByRole('heading', { level: 1 })).getByRole('button'));
    fireEvent.click(within(await screen.findByRole('dialog', { name: 'Details' })).getByRole('radio', { name: /Public/ }));

    await waitFor(() => expect(toastErrorSpy).toHaveBeenCalledWith("Your account can't publish maps."));
    expect(findPrivateSeriesInMapMock).not.toHaveBeenCalled();
    toastErrorSpy.mockRestore();
  });

  it('Versiuni restores a saved version and a local one', async () => {
    const setMapState = vi.fn();
    const setBaselineFromHash = vi.fn();
    const savedConfig = AdvancedMapAnalyticsUrlStateSchema.parse({ mapName: 'Saved version' });
    const localConfig = AdvancedMapAnalyticsUrlStateSchema.parse({ mapName: 'Local version' });
    useAuthMock.mockReturnValue({ isLoaded: true, isSignedIn: true });
    useMapQueryMock.mockReturnValue({ isLoading: false, error: null, data: mapData() });
    useMapLocalSnapshotsMock.mockReturnValue(
      localSnapshots({
        snapshots: [{ id: 4, mapId: 'map1', createdAt: '2026-12-08T10:00:00Z', updatedAt: '2026-12-08T10:00:00Z', source: 'auto', description: null, stateAtSave: 'private', mapState: localConfig, mapDescription: 'Local text', comparableHash: 'h4' }],
        restoreSnapshot: vi.fn().mockResolvedValue({ id: 4, mapState: localConfig, mapDescription: 'Local text' }),
        setBaselineFromHash,
      })
    );
    snapshotsQueryMock.mockReturnValue({
      isPending: false,
      isError: false,
      data: {
        snapshots: [{ snapshotId: 's9', createdAt: '2026-12-08T12:00:00Z', schemaVersion: 1, stateAtSave: 'private', title: 'Metro', description: null, config: savedConfig }],
        page: 1,
        pageSize: 20,
        total: 1,
        hasNextPage: false,
      },
    });
    fetchSnapshotMock.mockResolvedValue({ snapshotId: 's9', config: savedConfig });

    render(<MapAnalyticsEditorPage mapId="map1" mapState={TWO_SERIES} setMapState={setMapState} />);
    await waitFor(() => expect(setBaselineFromHash).toHaveBeenCalledTimes(1));

    await chooseMenuItem('Versions');
    fireEvent.click(within(await screen.findByRole('dialog', { name: 'Versions' })).getByRole('button', { name: 'Go back to it' }));
    await waitFor(() => expect(setMapState).toHaveBeenCalledWith(savedConfig));
    expect(fetchSnapshotMock).toHaveBeenCalledWith('map1', 's9');

    await chooseMenuItem('Versions');
    const dialog = await screen.findByRole('dialog', { name: 'Versions' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'In this browser' }));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Go back to it' }));
    await waitFor(() => expect(setMapState).toHaveBeenCalledWith(localConfig));
    expect(updateMapDescriptionMock).toHaveBeenCalledWith('map1', 'Local text');
    // A restore is not a save: the saved baseline stays.
    expect(setBaselineFromHash).toHaveBeenCalledTimes(1);
  });

  it('keeps the export backup best-effort when the local snapshot fails', async () => {
    const createManualSnapshot = vi.fn().mockRejectedValue(new Error('indexeddb unavailable'));
    const createObjectURL = vi.fn(() => 'blob:map-config');
    const revokeObjectURL = vi.fn();
    Object.defineProperty(URL, 'createObjectURL', { configurable: true, value: createObjectURL });
    Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, value: revokeObjectURL });
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
    const toastSuccessSpy = vi.spyOn(toast, 'success').mockImplementation(() => 'toast');
    useAuthMock.mockReturnValue({ isLoaded: true, isSignedIn: true });
    useMapQueryMock.mockReturnValue({ isLoading: false, error: null, data: mapData() });
    useMapLocalSnapshotsMock.mockReturnValue(localSnapshots({ createManualSnapshot }));

    render(<MapAnalyticsEditorPage mapId="map1" mapState={TWO_SERIES} setMapState={vi.fn()} />);
    await screen.findByTestId('map-workspace');
    await chooseMenuItem('Export the configuration');

    await waitFor(() => expect(toastSuccessSpy).toHaveBeenCalledWith('Configuration exported'));
    expect(createManualSnapshot).toHaveBeenCalledWith({ description: 'Backup before config export', stateAtSave: 'private' });
    expect(createObjectURL).toHaveBeenCalledTimes(1);
    expect(click).toHaveBeenCalledTimes(1);
    click.mockRestore();
    toastSuccessSpy.mockRestore();
  });

  it('imports a configuration file and forgets the undo steps', async () => {
    useAuthMock.mockReturnValue({ isLoaded: true, isSignedIn: true });
    useMapQueryMock.mockReturnValue({ isLoading: false, error: null, data: mapData() });
    useMapLocalSnapshotsMock.mockReturnValue(localSnapshots({ createManualSnapshot: vi.fn().mockResolvedValue(undefined) }));
    const store = createStore(TWO_SERIES);

    render(<StatefulPage store={store} />);
    await waitFor(() => expect(store.set).toHaveBeenCalled());
    act(() => lastWorkspaceProps().setMapState(toggleSecond));
    expect(screen.getByRole('button', { name: 'Undo the last change' })).toBeEnabled();

    const imported = { ...TWO_SERIES, mapName: 'Imported' };
    const file = new File([JSON.stringify({ mapState: imported, mapDescription: 'From a file' })], 'map.json', { type: 'application/json' });
    fireEvent.change(screen.getByTestId('map-config-file'), { target: { files: [file] } });

    await waitFor(() => expect(store.get().mapName).toBe('Imported'));
    expect(updateMapDescriptionMock).toHaveBeenCalledWith('map1', 'From a file');
    expect(screen.getByRole('button', { name: 'Undo the last change' })).toBeDisabled();
  });

  it('back with changes opens the leave dialog, after the field being typed in commits', async () => {
    useAuthMock.mockReturnValue({ isLoaded: true, isSignedIn: true });
    useMapQueryMock.mockReturnValue({ isLoading: false, error: null, data: mapData() });
    useMapLocalSnapshotsMock.mockReturnValue(localSnapshots({ isDirty: true }));

    const { rerender } = render(<MapAnalyticsEditorPage mapId="map1" mapState={TWO_SERIES} setMapState={vi.fn()} />);
    await screen.findByTestId('map-workspace');
    expect(screen.getByRole('link', { name: 'Back to Maps' })).toHaveAttribute('href', '/maps/editor?lang=en');
    const blockerOptions = useBlockerMock.mock.lastCall?.[0] as {
      shouldBlockFn: (args: { current: { pathname: string }; next: { pathname: string } }) => Promise<boolean>;
    };

    const field = screen.getByRole('textbox', { name: 'A field in the panel' });
    field.focus();
    const blurred = vi.fn();
    field.addEventListener('blur', blurred);
    await expect(blockerOptions.shouldBlockFn({ current: { pathname: '/maps/editor/map1' }, next: { pathname: '/maps/editor' } })).resolves.toBe(true);
    expect(blurred).toHaveBeenCalledTimes(1);
    // A change of the address alone (the same page) never asks.
    await expect(blockerOptions.shouldBlockFn({ current: { pathname: '/maps/editor/map1' }, next: { pathname: '/maps/editor/map1' } })).resolves.toBe(false);

    useBlockerMock.mockReturnValue({ status: 'blocked', reset: vi.fn(), proceed: vi.fn() });
    rerender(<MapAnalyticsEditorPage mapId="map1" mapState={TWO_SERIES} setMapState={vi.fn()} />);
    expect(await screen.findByText('Leave without saving?')).toBeInTheDocument();
  });

  it('a clean map leaves without asking', async () => {
    useAuthMock.mockReturnValue({ isLoaded: true, isSignedIn: true });
    useMapQueryMock.mockReturnValue({ isLoading: false, error: null, data: mapData() });
    useMapLocalSnapshotsMock.mockReturnValue(localSnapshots({ isDirty: false }));

    render(<MapAnalyticsEditorPage mapId="map1" mapState={TWO_SERIES} setMapState={vi.fn()} />);
    const blockerOptions = useBlockerMock.mock.lastCall?.[0] as {
      shouldBlockFn: (args: { current: { pathname: string }; next: { pathname: string } }) => Promise<boolean>;
    };
    await expect(blockerOptions.shouldBlockFn({ current: { pathname: '/maps/editor/map1' }, next: { pathname: '/maps/editor' } })).resolves.toBe(false);
  });

  it('shows unsaved changes dialog when blocker is blocked and calls reset/proceed', async () => {
    const resetMock = vi.fn();
    const proceedMock = vi.fn();
    useBlockerMock.mockReturnValue({
      status: 'blocked',
      reset: resetMock,
      proceed: proceedMock,
    });

    useAuthMock.mockReturnValue({ isLoaded: true, isSignedIn: true });
    useMapQueryMock.mockReturnValue({
      isLoading: false,
      error: null,
      data: {
        publicId: null,
        title: 'Map one',
        description: null,
        state: 'private',
        lastSnapshot: {
          config: AdvancedMapAnalyticsUrlStateSchema.parse({ mapName: 'Map one snapshot' }),
        },
      },
    });
    useMapLocalSnapshotsMock.mockReturnValue({
      snapshots: [],
      isLoading: false,
      isDirty: true,
      createManualSnapshot: vi.fn(),
      restoreSnapshot: vi.fn(),
      deleteSnapshot: vi.fn(),
      clearSnapshots: vi.fn(),
      markCurrentAsSaved: vi.fn(),
      setBaselineFromHash: vi.fn(),
    });

    render(
      <MapAnalyticsEditorPage
        mapId="map1"
        mapState={AdvancedMapAnalyticsUrlStateSchema.parse({})}
        setMapState={vi.fn()}
      />
    );

    await waitFor(() => {
      expect(screen.getByText('Leave without saving?')).toBeInTheDocument();
      // The series page's one-sentence dialog.
      expect(screen.getByText('You have 1 unsaved change to “Untitled map”.')).toBeInTheDocument();
    });

    act(() => {
      screen.getByRole('button', { name: 'Stay' }).click();
    });
    expect(resetMock).toHaveBeenCalled();

    act(() => {
      screen.getByRole('button', { name: 'Leave unsaved' }).click();
    });
    expect(proceedMock).toHaveBeenCalled();
  });

  async function renderDirty({
    visibility,
    blockingMessage = null,
  }: {
    visibility: 'private' | 'public';
    blockingMessage?: string | null;
  }) {
    const mutateAsync = vi.fn().mockResolvedValue({});
    const createManualSnapshot = vi.fn().mockResolvedValue(undefined);
    useSaveSnapshotMutationMock.mockReturnValue({ mutateAsync, isPending: false });
    useMapLocalSnapshotsMock.mockReturnValue(localSnapshots({ isDirty: true, createManualSnapshot }));
    useUploadedMapDatasetPublicGuardMock.mockReturnValue({
      privateDatasetTitles: blockingMessage ? ['Private dataset'] : [],
      blockingMessage,
      isChecking: false,
    });
    useAuthMock.mockReturnValue({ isLoaded: true, isSignedIn: true });
    useMapQueryMock.mockReturnValue({
      isLoading: false,
      error: null,
      data: {
        publicId: visibility === 'public' ? 'public_abc123' : null,
        title: 'Map one',
        description: null,
        state: visibility,
        lastSnapshot: {
          config: AdvancedMapAnalyticsUrlStateSchema.parse({ mapName: 'Map one' }),
        },
      },
    });

    const { unmount } = render(
      <MapAnalyticsEditorPage
        mapId="map1"
        mapState={AdvancedMapAnalyticsUrlStateSchema.parse({ mapName: 'Map one' })}
        setMapState={vi.fn()}
      />
    );

    const save = await screen.findByRole('button', { name: 'Save' });
    return { mutateAsync, createManualSnapshot, save, unmount };
  }

  it.each(['private', 'public'] as const)(
    'saves a %s map at once, without sending a visibility, and records the current visibility locally',
    async (visibility) => {
      const { mutateAsync, createManualSnapshot, save } = await renderDirty({ visibility });
      await act(async () => {
        fireEvent.click(save);
      });

      // The field being typed in commits first (a task), then the save runs.
      await waitFor(() => expect(mutateAsync).toHaveBeenCalledTimes(1));
      const saveInput = mutateAsync.mock.calls[0]?.[0] as Record<string, unknown>;
      expect(saveInput).toEqual(
        expect.objectContaining({
          mapId: 'map1',
          title: 'Map one',
          description: null,
          mapPatch: { description: null },
        })
      );
      expect(saveInput).not.toHaveProperty('stateAtSave');
      expect(saveInput).not.toHaveProperty('mapPatch.state');
      await waitFor(() => expect(createManualSnapshot).toHaveBeenCalled());
      expect(createManualSnapshot).toHaveBeenCalledWith({
        description: null,
        stateAtSave: visibility,
      });
    }
  );

  it('Ctrl+S saves the map once and exports nothing', async () => {
    const createObjectURL = vi.fn(() => 'blob:x');
    Object.defineProperty(URL, 'createObjectURL', { configurable: true, value: createObjectURL });
    const { mutateAsync } = await renderDirty({ visibility: 'private' });

    await act(async () => {
      fireEvent.keyDown(document.body, { key: 's', ctrlKey: true });
    });

    await waitFor(() => expect(mutateAsync).toHaveBeenCalledTimes(1));
    expect(createObjectURL).not.toHaveBeenCalled();
  });

  it('still saves a private map that uses a private dataset', async () => {
    const { mutateAsync, save } = await renderDirty({
      visibility: 'private',
      blockingMessage: 'Public maps can use only unlisted or public datasets.',
    });
    await act(async () => {
      fireEvent.click(save);
    });

    await waitFor(() => expect(mutateAsync).toHaveBeenCalledTimes(1));
  });

  it('does not save a public map that uses a private dataset', async () => {
    const toastErrorSpy = vi.spyOn(toast, 'error').mockImplementation(() => 'toast');

    const { mutateAsync, createManualSnapshot, save } = await renderDirty({
      visibility: 'public',
      blockingMessage: 'Public maps can use only unlisted or public datasets.',
    });
    await act(async () => {
      fireEvent.click(save);
    });

    await waitFor(() => expect(toastErrorSpy).toHaveBeenCalledWith('Public maps can use only unlisted or public datasets.'));
    expect(mutateAsync).not.toHaveBeenCalled();
    expect(createManualSnapshot).not.toHaveBeenCalled();
    toastErrorSpy.mockRestore();
  });

  // ---- Fix round 1

  it('a switch to another map forgets the undo steps of the first (I1)', async () => {
    useAuthMock.mockReturnValue({ isLoaded: true, isSignedIn: true });
    useMapQueryMock.mockReturnValue({ isLoading: false, error: null, data: mapData() });
    useMapLocalSnapshotsMock.mockReturnValue(localSnapshots());
    const store = createStore(TWO_SERIES);

    const { rerender } = render(<StatefulPage store={store} />);
    await waitFor(() => expect(store.set).toHaveBeenCalled());
    act(() => lastWorkspaceProps().setMapState(toggleSecond));
    expect(screen.getByRole('button', { name: 'Undo the last change' })).toBeEnabled();

    // The second map's load never ends here: only the switch itself may forget the first map's steps (and, Astra A5,
    // nothing is offered to edit before that load ends).
    getLatestLocalMapSnapshotMock.mockReturnValue(new Promise(() => undefined));
    rerender(<StatefulPage store={store} mapId="map2" />);

    await waitFor(() => expect(screen.queryByTestId('map-workspace')).toBeNull());
    expect(screen.queryByRole('button', { name: 'Undo the last change' })).toBeNull();
    fireEvent.keyDown(document.body, { key: 'z', ctrlKey: true });
    expect(enabledOfSecond(store.get())).toBe(false);
  });

  it('treats the server’s „Untitled map” as untitled: muted in the bar, empty in Detalii (L1)', async () => {
    const untitled = { ...TWO_SERIES, mapName: 'Untitled map' };
    useAuthMock.mockReturnValue({ isLoaded: true, isSignedIn: true });
    useMapQueryMock.mockReturnValue({ isLoading: false, error: null, data: mapData({ title: 'Untitled map', lastSnapshot: { snapshotId: 's9', config: untitled } }) });
    useMapLocalSnapshotsMock.mockReturnValue(localSnapshots());

    render(<MapAnalyticsEditorPage mapId="map1" mapState={untitled} setMapState={vi.fn()} />);
    await screen.findByTestId('map-workspace');

    expect(within(screen.getByRole('heading', { level: 1 })).getByRole('button')).toHaveClass('text-muted-foreground');
    fireEvent.click(within(screen.getByRole('heading', { level: 1 })).getByRole('button'));
    expect(within(await screen.findByRole('dialog', { name: 'Details' })).getByRole('textbox', { name: 'Title' })).toHaveValue('');
  });

  it('leaving with changes gives the focus back to the back link, and „Save and leave” saves first (L2)', async () => {
    const mutateAsync = vi.fn().mockResolvedValue({});
    const proceed = vi.fn();
    useSaveSnapshotMutationMock.mockReturnValue({ mutateAsync, isPending: false });
    useAuthMock.mockReturnValue({ isLoaded: true, isSignedIn: true });
    useMapQueryMock.mockReturnValue({ isLoading: false, error: null, data: mapData() });
    useMapLocalSnapshotsMock.mockReturnValue(localSnapshots({ isDirty: true, createManualSnapshot: vi.fn().mockResolvedValue(undefined) }));

    const { rerender } = render(<MapAnalyticsEditorPage mapId="map1" mapState={toggleSecond(TWO_SERIES)} setMapState={vi.fn()} />);
    await screen.findByTestId('map-workspace');
    const back = screen.getByRole('link', { name: 'Back to Maps' });
    back.focus();
    const blockerOptions = useBlockerMock.mock.lastCall?.[0] as {
      shouldBlockFn: (args: { current: { pathname: string }; next: { pathname: string } }) => Promise<boolean>;
    };
    await expect(blockerOptions.shouldBlockFn({ current: { pathname: '/maps/editor/map1' }, next: { pathname: '/maps/editor' } })).resolves.toBe(true);
    expect(document.activeElement).toBe(back);

    useBlockerMock.mockReturnValue({ status: 'blocked', reset: vi.fn(), proceed });
    rerender(<MapAnalyticsEditorPage mapId="map1" mapState={toggleSecond(TWO_SERIES)} setMapState={vi.fn()} />);
    const dialog = await screen.findByRole('alertdialog');
    expect(within(dialog).getByText('You have 1 unsaved change to “Metro”.')).toBeInTheDocument();
    await act(async () => {
      fireEvent.click(within(dialog).getByRole('button', { name: 'Save and leave' }));
    });
    await waitFor(() => expect(proceed).toHaveBeenCalledTimes(1));
    expect(mutateAsync).toHaveBeenCalledTimes(1);
  });

  it('a confirmed delete stops reading the deleted map (L3)', async () => {
    useAuthMock.mockReturnValue({ isLoaded: true, isSignedIn: true });
    useMapQueryMock.mockReturnValue({ isLoading: false, error: null, data: mapData() });
    useMapLocalSnapshotsMock.mockReturnValue(localSnapshots());
    deleteMapMock.mockResolvedValue(undefined);

    render(<MapAnalyticsEditorPage mapId="map1" mapState={TWO_SERIES} setMapState={vi.fn()} />);
    await screen.findByTestId('map-workspace');
    await chooseMenuItem('Delete the map');
    const confirm = await screen.findByRole('alertdialog');
    const readsBefore = useMapQueryMock.mock.calls.length;
    fireEvent.click(within(confirm).getByRole('button', { name: 'Delete the map' }));

    await waitFor(() => expect(navigateMock).toHaveBeenCalled());
    const readsAfter = useMapQueryMock.mock.calls.slice(readsBefore);
    expect(readsAfter.length).toBeGreaterThan(0);
    expect(readsAfter.every(([, enabled]) => enabled === false)).toBe(true);
  });

  it('Ctrl+S commits the field being typed in, then saves it (M1)', async () => {
    const mutateAsync = vi.fn().mockResolvedValue({});
    useSaveSnapshotMutationMock.mockReturnValue({ mutateAsync, isPending: false });
    useAuthMock.mockReturnValue({ isLoaded: true, isSignedIn: true });
    useMapQueryMock.mockReturnValue({ isLoading: false, error: null, data: mapData() });
    useMapLocalSnapshotsMock.mockReturnValue(localSnapshots({ isDirty: true, createManualSnapshot: vi.fn().mockResolvedValue(undefined) }));
    const store = createStore(TWO_SERIES);

    render(<StatefulPage store={store} />);
    await screen.findByRole('button', { name: 'Save' });
    const field = screen.getByRole('textbox', { name: 'A field in the panel' });
    field.focus();
    fireEvent.change(field, { target: { value: 'Typed, not yet committed' } });

    await act(async () => {
      fireEvent.keyDown(field, { key: 's', ctrlKey: true });
    });

    await waitFor(() => expect(mutateAsync).toHaveBeenCalledTimes(1));
    const input = mutateAsync.mock.calls[0]?.[0] as { title: string; mapState: MapState };
    expect(input.title).toBe('Typed, not yet committed');
    expect(input.mapState.mapName).toBe('Typed, not yet committed');
  });

  it('a failed save says so in our words, never the API message (M4)', async () => {
    const toastErrorSpy = vi.spyOn(toast, 'error').mockImplementation(() => 'toast');
    const { mutateAsync, save } = await renderDirty({ visibility: 'private' });
    mutateAsync.mockRejectedValue(new Error('duplicate key value violates unique constraint'));

    await act(async () => {
      fireEvent.click(save);
    });

    await waitFor(() => expect(toastErrorSpy).toHaveBeenCalledWith('Not saved. Your changes are still here; try again.', expect.anything()));
    expect(toastErrorSpy).not.toHaveBeenCalledWith('duplicate key value violates unique constraint');
    toastErrorSpy.mockRestore();
  });

  it.each(['before retry', 'during field commit'])('ignores a failed save action when the editor leaves %s', async (when) => {
    const error = vi.spyOn(toast, 'error').mockImplementation(() => 'toast');
    const { save, mutateAsync, unmount } = await renderDirty({ visibility: 'private' });
    mutateAsync.mockRejectedValue(new Error('offline'));
    fireEvent.click(save);
    await waitFor(() => expect(error).toHaveBeenCalled());
    const retry = error.mock.lastCall?.[1]?.action as { label: string; onClick: () => void };
    error.mockRestore();
    expect(retry.label).toBe('Try again');
    mutateAsync.mockClear();
    if (when === 'before retry') unmount();
    retry.onClick();
    if (when === 'during field commit') unmount();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(mutateAsync).not.toHaveBeenCalled();
  });

  it('says the map is saved without a full stop (M7)', async () => {
    const toastSuccessSpy = vi.spyOn(toast, 'success').mockImplementation(() => 'toast');
    const { save } = await renderDirty({ visibility: 'private' });
    await act(async () => {
      fireEvent.click(save);
    });
    await waitFor(() => expect(toastSuccessSpy).toHaveBeenCalledWith('The map is saved'));
    toastSuccessSpy.mockRestore();
  });

  it('saving with no title opens Detalii on the title and saves nothing, then saves once it is written (M9)', async () => {
    const mutateAsync = vi.fn().mockResolvedValue({});
    useSaveSnapshotMutationMock.mockReturnValue({ mutateAsync, isPending: false });
    useAuthMock.mockReturnValue({ isLoaded: true, isSignedIn: true });
    const untitled = { ...TWO_SERIES, mapName: '' };
    useMapQueryMock.mockReturnValue({ isLoading: false, error: null, data: mapData({ title: 'Untitled map', lastSnapshot: { snapshotId: 's9', config: untitled } }) });
    useMapLocalSnapshotsMock.mockReturnValue(localSnapshots({ isDirty: true, createManualSnapshot: vi.fn().mockResolvedValue(undefined) }));
    const store = createStore(untitled);

    render(<StatefulPage store={store} />);
    const save = await screen.findByRole('button', { name: 'Save' });
    await act(async () => {
      fireEvent.click(save);
    });

    const sheet = await screen.findByRole('dialog', { name: 'Details' });
    const title = within(sheet).getByRole('textbox', { name: 'Title' });
    await waitFor(() => expect(document.activeElement).toBe(title));
    expect(within(sheet).getByText('Write a title: it is how you find the map in the list.')).toBeInTheDocument();
    expect(mutateAsync).not.toHaveBeenCalled();

    fireEvent.change(title, { target: { value: 'Metro' } });
    fireEvent.click(within(sheet).getByRole('button', { name: 'All done' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Details' })).toBeNull());
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    });
    await waitFor(() => expect(mutateAsync).toHaveBeenCalledTimes(1));
    expect((mutateAsync.mock.calls[0]?.[0] as { title: string }).title).toBe('Metro');
  });

  it('„Save and leave” on an untitled map stays and opens Detalii with the focus in the title (fix 2, F1)', async () => {
    const mutateAsync = vi.fn().mockResolvedValue({});
    const proceed = vi.fn();
    useSaveSnapshotMutationMock.mockReturnValue({ mutateAsync, isPending: false });
    useAuthMock.mockReturnValue({ isLoaded: true, isSignedIn: true });
    const untitled = { ...TWO_SERIES, mapName: '' };
    useMapQueryMock.mockReturnValue({ isLoading: false, error: null, data: mapData({ lastSnapshot: { snapshotId: 's9', config: TWO_SERIES } }) });
    useMapLocalSnapshotsMock.mockReturnValue(localSnapshots({ isDirty: true }));
    const page = () => <MapAnalyticsEditorPage mapId="map1" mapState={untitled} setMapState={vi.fn()} />;

    const { rerender } = render(page());
    // Saved state resolved: there is something to save.
    await screen.findByRole('button', { name: 'Save' });
    screen.getByRole('link', { name: 'Back to Maps' }).focus();
    const reset = vi.fn(() => {
      useBlockerMock.mockReturnValue({ status: 'idle', reset: vi.fn(), proceed: vi.fn() });
    });
    useBlockerMock.mockReturnValue({ status: 'blocked', reset, proceed });
    rerender(page());
    fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Save and leave' }));
    await waitFor(() => expect(reset).toHaveBeenCalled());
    rerender(page());

    const title = within(await screen.findByRole('dialog', { name: 'Details' })).getByRole('textbox', { name: 'Title' });
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    await waitFor(() => expect(title).toHaveFocus());
    expect(proceed).not.toHaveBeenCalled();
    expect(mutateAsync).not.toHaveBeenCalled();
  });
  // ---- R13 final fix

  it('a map renamed in the hub opens under its new title, clean, and Save sends that title (I1)', async () => {
    const mutateAsync = vi.fn().mockResolvedValue({});
    const setBaselineFromHash = vi.fn();
    useSaveSnapshotMutationMock.mockReturnValue({ mutateAsync, isPending: false });
    useAuthMock.mockReturnValue({ isLoaded: true, isSignedIn: true });
    // The hub's rename changes the map's title, not the last version's „Metro”.
    useMapQueryMock.mockReturnValue({ isLoading: false, error: null, data: mapData({ title: 'Harta nouă' }) });
    useMapLocalSnapshotsMock.mockReturnValue(localSnapshots({ setBaselineFromHash }));
    const store = createStore(TWO_SERIES);

    const { rerender } = render(<StatefulPage store={store} />);

    await waitFor(() => expect(store.get().mapName).toBe('Harta nouă'));
    expect(within(screen.getByRole('heading', { level: 1 })).getByRole('button', { name: 'Harta nouă' })).toBeInTheDocument();
    // Clean: the saved state it is compared with carries the same title.
    expect(setBaselineFromHash).toHaveBeenCalledWith(createComparableMapEditorHash(store.get(), ''));

    // A later change, then Save: the title sent is the map's, not the old name.
    useMapLocalSnapshotsMock.mockReturnValue(localSnapshots({ isDirty: true, createManualSnapshot: vi.fn().mockResolvedValue(undefined) }));
    act(() => lastWorkspaceProps().setMapState(toggleSecond));
    rerender(<StatefulPage store={store} />);
    await act(async () => {
      fireEvent.click(await screen.findByRole('button', { name: 'Save' }));
    });
    await waitFor(() => expect(mutateAsync).toHaveBeenCalledTimes(1));
    expect((mutateAsync.mock.calls[0]?.[0] as { title: string }).title).toBe('Harta nouă');
  });

  it('counts the leave dialog’s changes against the map’s title, not its last version’s name (I1)', async () => {
    useBlockerMock.mockReturnValue({ status: 'blocked', reset: vi.fn(), proceed: vi.fn() });
    useAuthMock.mockReturnValue({ isLoaded: true, isSignedIn: true });
    useMapQueryMock.mockReturnValue({ isLoading: false, error: null, data: mapData({ title: 'Harta nouă' }) });
    useMapLocalSnapshotsMock.mockReturnValue(localSnapshots({ isDirty: true }));

    // One change, the second series: the title the editor opened with is the map's own, not a change.
    render(<MapAnalyticsEditorPage mapId="map1" mapState={{ ...toggleSecond(TWO_SERIES), mapName: 'Harta nouă' }} setMapState={vi.fn()} />);

    expect(await screen.findByText('You have 1 unsaved change to “Harta nouă”.')).toBeInTheDocument();
  });

  it('Owner (keep backups) 2: „Leave unsaved” forgets the tab’s draft and keeps the automatic versions, which a fresh tab does not resume', async () => {
    const proceed = vi.fn();
    useBlockerMock.mockReturnValue({ status: 'blocked', reset: vi.fn(), proceed });
    useAuthMock.mockReturnValue({ isLoaded: true, isSignedIn: true, user: { id: 'alice' } });
    useMapQueryMock.mockReturnValue({ isLoading: false, error: null, data: savedMapData() });
    useMapLocalSnapshotsMock.mockReturnValue(localSnapshots({ isDirty: true, snapshots: [backupBeforeBarrier()] }));

    const { unmount } = render(<MapAnalyticsEditorPage mapId="map1" mapState={toggleSecond(TWO_SERIES)} setMapState={vi.fn()} />);
    fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Leave unsaved' }));
    expect(proceed).toHaveBeenCalledTimes(1);
    // Nothing goes while the page still shows the map.
    expect(clearDraftMock).not.toHaveBeenCalled();

    unmount();
    expect(clearDraftMock).toHaveBeenCalledWith('map1');

    useBlockerMock.mockReturnValue({ status: 'idle', reset: vi.fn(), proceed: vi.fn() });
    await expectFreshTabOpensSaved();
  });

  it('keeps the draft and the local versions when the page goes any other way (I3)', async () => {
    useAuthMock.mockReturnValue({ isLoaded: true, isSignedIn: true });
    useMapQueryMock.mockReturnValue({ isLoading: false, error: null, data: mapData() });
    useMapLocalSnapshotsMock.mockReturnValue(localSnapshots({ isDirty: true }));

    const { unmount } = render(<MapAnalyticsEditorPage mapId="map1" mapState={toggleSecond(TWO_SERIES)} setMapState={vi.fn()} />);
    unmount();

    expect(clearDraftMock).not.toHaveBeenCalled();
    // Nor does any automatic version stop resuming: the next visit offers the unsaved work again.
    expect(getResumeBarrier(JSON.stringify([null, 'map1']))).toBeNaN();
  });

  it.each([
    { state: 'nothing unsaved', isDirty: false, ignoreBlocker: true },
    { state: 'unsaved changes', isDirty: true, ignoreBlocker: false },
  ])('„Make a copy” with $state: straight to the copy, or the leave dialog first (M-copy)', async ({ isDirty, ignoreBlocker }) => {
    useAuthMock.mockReturnValue({ isLoaded: true, isSignedIn: true });
    useMapQueryMock.mockReturnValue({ isLoading: false, error: null, data: mapData() });
    useMapLocalSnapshotsMock.mockReturnValue(localSnapshots({ isDirty }));

    render(<MapAnalyticsEditorPage mapId="map1" mapState={TWO_SERIES} setMapState={vi.fn()} />);
    await screen.findByTestId('map-workspace');
    await chooseMenuItem('Make a copy');

    await waitFor(() => expect(navigateMock).toHaveBeenCalledTimes(1));
    expect(navigateMock).toHaveBeenCalledWith(expect.objectContaining({ to: '/maps/editor/new', ignoreBlocker }));
  });

  it.each([
    { case: '„Buget 2025”', mapName: 'Buget 2025', copyName: 'Buget 2025 (copy)' },
    { case: 'an untitled map (the server’s „Untitled map”)', mapName: 'Untitled map', copyName: '' },
    { case: 'an untitled map (no title)', mapName: '', copyName: '' },
  ])('owner 10 Dec: „Make a copy” of $case names the copy „$copyName”', async ({ mapName, copyName }) => {
    useAuthMock.mockReturnValue({ isLoaded: true, isSignedIn: true });
    useMapQueryMock.mockReturnValue({ isLoading: false, error: null, data: mapData({ title: mapName }) });
    useMapLocalSnapshotsMock.mockReturnValue(localSnapshots());

    render(<MapAnalyticsEditorPage mapId="map1" mapState={{ ...TWO_SERIES, mapName }} setMapState={vi.fn()} />);
    await screen.findByTestId('map-workspace');
    await chooseMenuItem('Make a copy');

    await waitFor(() => expect(navigateMock).toHaveBeenCalledTimes(1));
    const { search } = navigateMock.mock.lastCall?.[0] as { search: { cloneRef: string } };
    expect(consumeMapCloneHandoff(search.cloneRef)?.mapState.mapName).toBe(copyName);
  });
  it('a title typed and not saved survives a resume of the tab’s draft, and counts as a change (follow-up)', async () => {
    const setBaselineFromHash = vi.fn();
    useAuthMock.mockReturnValue({ isLoaded: true, isSignedIn: true });
    useMapQueryMock.mockReturnValue({
      isLoading: false,
      error: null,
      data: mapData({ lastSnapshot: { snapshotId: 's9', createdAt: '2026-12-09T10:00:00.000Z', config: TWO_SERIES } }),
    });
    useMapLocalSnapshotsMock.mockReturnValue(localSnapshots({ setBaselineFromHash }));
    // Opened under „Metro”, then „Harta mea” typed in Detalii and left unsaved.
    mapEditorDraftByMapId.set('map1', { mapDescription: '', updatedAt: '2026-12-09T11:00:00.000Z', openedTitle: 'Metro' });
    const store = createStore({ ...TWO_SERIES, mapName: 'Harta mea' });

    render(<StatefulPage store={store} />);

    await waitFor(() => expect(setOpenedTitleMock).toHaveBeenCalledWith('Metro'));
    expect(store.get().mapName).toBe('Harta mea');
    expect(setBaselineFromHash).toHaveBeenCalledWith(createComparableMapEditorHash(TWO_SERIES, ''));
    expect(createComparableMapEditorHash(store.get(), '')).not.toBe(createComparableMapEditorHash(TWO_SERIES, ''));
    expect(useMapLocalSnapshotsMock).toHaveBeenLastCalledWith(expect.objectContaining({ openedTitle: 'Metro' }));
  });

  // ---- Astra round 1

  it('Astra A5: until the map’s starting state is resolved, there is no workspace and no shortcut changes it', async () => {
    const pending = createDeferredPromise<null>();
    getLatestLocalMapSnapshotMock.mockReturnValue(pending.promise);
    useAuthMock.mockReturnValue({ isLoaded: true, isSignedIn: true });
    useMapQueryMock.mockReturnValue({ isLoading: false, error: null, data: mapData() });
    useMapLocalSnapshotsMock.mockReturnValue(localSnapshots());
    const store = createStore(AdvancedMapAnalyticsUrlStateSchema.parse({}));

    render(<StatefulPage store={store} />);
    expect(screen.queryByTestId('map-workspace')).toBeNull();
    expect(screen.getByText('Loading map editor...')).toBeInTheDocument();
    fireEvent.keyDown(document.body, { key: 'z', ctrlKey: true });
    fireEvent.keyDown(document.body, { key: 's', ctrlKey: true });
    expect(store.set).not.toHaveBeenCalled();

    await act(async () => pending.resolve(null));
    expect(await screen.findByTestId('map-workspace')).toBeInTheDocument();
    expect(store.get().mapName).toBe('Metro');
  });

  it('Astra A6: a saved title becomes the title the map was opened under, so A → B (saved) → A survives a reload', async () => {
    const mutateAsync = vi.fn().mockResolvedValue({});
    useSaveSnapshotMutationMock.mockReturnValue({ mutateAsync, isPending: false });
    useAuthMock.mockReturnValue({ isLoaded: true, isSignedIn: true });
    useMapQueryMock.mockReturnValue({ isLoading: false, error: null, data: mapData() });
    useMapLocalSnapshotsMock.mockReturnValue(localSnapshots({ isDirty: true, createManualSnapshot: vi.fn().mockResolvedValue(undefined) }));
    const store = createStore(TWO_SERIES);

    const view = render(<StatefulPage store={store} />);
    await waitFor(() => expect(setOpenedTitleMock).toHaveBeenCalledWith('Metro'));
    act(() => lastWorkspaceProps().setMapState((previous) => ({ ...previous, mapName: 'Metro B' })));
    await act(async () => {
      fireEvent.click(await screen.findByRole('button', { name: 'Save' }));
    });
    await waitFor(() => expect(mutateAsync).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(setOpenedTitleMock).toHaveBeenLastCalledWith('Metro B'));
    view.unmount();

    // „Metro” typed again, unsaved; the tab reloads with the server at „Metro B”.
    mapEditorDraftByMapId.set('map1', { mapDescription: '', updatedAt: '2099-01-01T10:00:00.000Z', openedTitle: setOpenedTitleMock.mock.lastCall?.[0] as string });
    useMapQueryMock.mockReturnValue({
      isLoading: false,
      error: null,
      data: mapData({ title: 'Metro B', lastSnapshot: { snapshotId: 's10', createdAt: '2026-12-09T10:00:00.000Z', config: { ...TWO_SERIES, mapName: 'Metro B' } } }),
    });
    const reloaded = createStore({ ...TWO_SERIES, mapName: 'Metro' });
    render(<StatefulPage store={reloaded} />);
    await screen.findByTestId('map-workspace');
    expect(reloaded.get().mapName).toBe('Metro');
  });

  /** The saved map, saved a minute ago. */
  function savedMapData() {
    return mapData({ lastSnapshot: { snapshotId: 's9', createdAt: new Date(Date.now() - 60_000).toISOString(), config: TWO_SERIES } });
  }
  /** An automatic version written after the save and before the author went back to the saved map. */
  function backupBeforeBarrier() {
    const at = new Date(Date.now() - 1_000).toISOString();
    return { id: 4, mapId: JSON.stringify(['alice', 'map1']), createdAt: at, updatedAt: at, source: 'auto', description: null, stateAtSave: 'private', mapState: toggleSecond(TWO_SERIES), mapDescription: '', comparableHash: 'h4' };
  }
  /** A fresh tab (no tab draft) on the same map: it opens the saved map, and Versiuni still lists the backup. */
  async function expectFreshTabOpensSaved() {
    mapEditorDraftByMapId.set('map1', { mapDescription: '', updatedAt: null });
    getLatestLocalMapSnapshotMock.mockResolvedValue(backupBeforeBarrier());
    useMapLocalSnapshotsMock.mockReturnValue(localSnapshots({ snapshots: [backupBeforeBarrier()] }));
    const fresh = createStore(AdvancedMapAnalyticsUrlStateSchema.parse({}));
    render(<StatefulPage store={fresh} />);
    await screen.findByTestId('map-workspace');
    expect(enabledOfSecond(fresh.get())).toBe(true); // the saved map, not the backup's second series off
    await chooseMenuItem('Versions');
    const dialog = await screen.findByRole('dialog', { name: 'Versions' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'In this browser' }));
    expect(within(dialog).getByText('automatic')).toBeInTheDocument();
  }

  it('Owner (keep backups) 1: undo back to the saved map keeps the automatic versions; a fresh tab opens clean and still lists them', async () => {
    useAuthMock.mockReturnValue({ isLoaded: true, isSignedIn: true, user: { id: 'alice' } });
    useMapQueryMock.mockReturnValue({ isLoading: false, error: null, data: savedMapData() });
    useMapLocalSnapshotsMock.mockReturnValue(localSnapshots());
    const store = createStore(TWO_SERIES);
    const view = render(<StatefulPage store={store} />);
    await screen.findByTestId('map-workspace');

    // An edit (dirty), then undo to the saved state (clean).
    useMapLocalSnapshotsMock.mockReturnValue(localSnapshots({ isDirty: true }));
    view.rerender(<StatefulPage store={store} />);
    useMapLocalSnapshotsMock.mockReturnValue(localSnapshots({ isDirty: false }));
    view.rerender(<StatefulPage store={store} />);
    view.unmount();

    await expectFreshTabOpensSaved();
  });

  it('Owner (keep backups) 3: an automatic version written after going back to the saved map does resume', async () => {
    useAuthMock.mockReturnValue({ isLoaded: true, isSignedIn: true, user: { id: 'alice' } });
    useMapQueryMock.mockReturnValue({ isLoading: false, error: null, data: savedMapData() });
    useMapLocalSnapshotsMock.mockReturnValue(localSnapshots());
    const store = createStore(TWO_SERIES);
    const view = render(<StatefulPage store={store} />);
    await screen.findByTestId('map-workspace');
    useMapLocalSnapshotsMock.mockReturnValue(localSnapshots({ isDirty: true }));
    view.rerender(<StatefulPage store={store} />);
    useMapLocalSnapshotsMock.mockReturnValue(localSnapshots({ isDirty: false }));
    view.rerender(<StatefulPage store={store} />);
    view.unmount();

    // A later edit, backed up after that: a fresh tab resumes it.
    const later = new Date(Date.now() + 60_000).toISOString();
    mapEditorDraftByMapId.set('map1', { mapDescription: '', updatedAt: null });
    getLatestLocalMapSnapshotMock.mockResolvedValue({ ...backupBeforeBarrier(), id: 5, createdAt: later, updatedAt: later });
    const fresh = createStore(AdvancedMapAnalyticsUrlStateSchema.parse({}));
    render(<StatefulPage store={fresh} />);
    await screen.findByTestId('map-workspace');
    expect(enabledOfSecond(fresh.get())).toBe(false);
  });

  it('Astra A8: a slow restore keeps Versions open, its row busy and nothing closing it, until the version is in', async () => {
    const setMapState = vi.fn();
    const savedConfig = AdvancedMapAnalyticsUrlStateSchema.parse({ mapName: 'Saved version' });
    const answer = createDeferredPromise<{ snapshotId: string; config: MapState }>();
    useAuthMock.mockReturnValue({ isLoaded: true, isSignedIn: true });
    useMapQueryMock.mockReturnValue({ isLoading: false, error: null, data: mapData() });
    useMapLocalSnapshotsMock.mockReturnValue(localSnapshots());
    snapshotsQueryMock.mockReturnValue({
      isPending: false,
      isError: false,
      data: {
        snapshots: [{ snapshotId: 's9', createdAt: '2026-12-08T12:00:00Z', schemaVersion: 1, stateAtSave: 'private', title: 'Metro', description: null, config: savedConfig }],
        page: 1,
        pageSize: 20,
        total: 1,
        hasNextPage: false,
      },
    });
    fetchSnapshotMock.mockReturnValue(answer.promise);

    render(<MapAnalyticsEditorPage mapId="map1" mapState={TWO_SERIES} setMapState={setMapState} />);
    await screen.findByTestId('map-workspace');
    await chooseMenuItem('Versions');
    const dialog = await screen.findByRole('dialog', { name: 'Versions' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Go back to it' }));

    const busy = await within(dialog).findByRole('button', { name: 'Loading the version…' });
    expect(busy).toHaveAttribute('aria-disabled', 'true');
    fireEvent.click(busy);
    expect(fetchSnapshotMock).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('dialog', { name: 'Versions' })).toBeInTheDocument();
    expect(setMapState).not.toHaveBeenCalledWith(savedConfig);

    await act(async () => answer.resolve({ snapshotId: 's9', config: savedConfig }));
    await waitFor(() => expect(setMapState).toHaveBeenCalledWith(savedConfig));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Versions' })).toBeNull());
  });

  function slowRestore() {
    const answer = createDeferredPromise<{ snapshotId: string; config: MapState }>();
    const savedConfig = AdvancedMapAnalyticsUrlStateSchema.parse({ mapName: 'Saved version' });
    useAuthMock.mockReturnValue({ isLoaded: true, isSignedIn: true });
    useMapQueryMock.mockReturnValue({ isLoading: false, error: null, data: mapData() });
    useMapLocalSnapshotsMock.mockReturnValue(localSnapshots());
    snapshotsQueryMock.mockReturnValue({
      isPending: false,
      isError: false,
      data: {
        snapshots: [{ snapshotId: 's9', createdAt: '2026-12-08T12:00:00Z', schemaVersion: 1, stateAtSave: 'private', title: 'Metro', description: null, config: savedConfig }],
        page: 1,
        pageSize: 20,
        total: 1,
        hasNextPage: false,
      },
    });
    fetchSnapshotMock.mockReturnValue(answer.promise);
    return { answer, savedConfig };
  }

  async function startRestore() {
    await screen.findByTestId('map-workspace');
    await chooseMenuItem('Versions');
    const dialog = await screen.findByRole('dialog', { name: 'Versions' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Go back to it' }));
    await within(dialog).findByRole('button', { name: 'Loading the version…' });
    return dialog;
  }

  it('post-Astra M1: Close abandons a restore that hangs; its late answer changes nothing', async () => {
    const toastSuccessSpy = vi.spyOn(toast, 'success').mockImplementation(() => 'toast');
    const { answer, savedConfig } = slowRestore();
    const setMapState = vi.fn();
    render(<MapAnalyticsEditorPage mapId="map1" mapState={TWO_SERIES} setMapState={setMapState} />);
    const dialog = await startRestore();

    const closeButtons = within(dialog).getAllByRole('button', { name: 'Close' });
    fireEvent.click(closeButtons[closeButtons.length - 1]);
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Versions' })).toBeNull());
    expect(screen.getByRole('button', { name: 'Undo the last change' })).toBeInTheDocument();

    await act(async () => answer.resolve({ snapshotId: 's9', config: savedConfig }));
    expect(setMapState).not.toHaveBeenCalledWith(savedConfig);
    expect(toastSuccessSpy).not.toHaveBeenCalledWith("You're back to the chosen version. Save to keep it.");
    toastSuccessSpy.mockRestore();
  });

  it('post-Astra I1: a restore answered after the page has gone writes nothing to the map left', async () => {
    const toastSuccessSpy = vi.spyOn(toast, 'success').mockImplementation(() => 'toast');
    const { answer, savedConfig } = slowRestore();
    const setMapState = vi.fn();
    const view = render(<MapAnalyticsEditorPage mapId="map1" mapState={TWO_SERIES} setMapState={setMapState} />);
    await startRestore();
    setMapState.mockClear();
    updateMapDescriptionMock.mockClear();

    view.unmount();
    await act(async () => answer.resolve({ snapshotId: 's9', config: savedConfig }));
    expect(setMapState).not.toHaveBeenCalled();
    expect(updateMapDescriptionMock).not.toHaveBeenCalled();
    expect(toastSuccessSpy).not.toHaveBeenCalledWith("You're back to the chosen version. Save to keep it.");
    toastSuccessSpy.mockRestore();
  });

  it('post-Astra I1: the workspace’s writes after the page has gone (a late paste) are dropped', async () => {
    useAuthMock.mockReturnValue({ isLoaded: true, isSignedIn: true });
    useMapQueryMock.mockReturnValue({ isLoading: false, error: null, data: mapData() });
    useMapLocalSnapshotsMock.mockReturnValue(localSnapshots());
    const store = createStore(TWO_SERIES);
    const view = render(<StatefulPage store={store} />);
    await screen.findByTestId('map-workspace');
    const lateWrite = lastWorkspaceProps().setMapState;
    store.set.mockClear();

    view.unmount();
    lateWrite(toggleSecond);
    expect(store.set).not.toHaveBeenCalled();
  });

  it('Astra r2 8: while a version is on its way, Save does nothing (button off, Ctrl+S ignored)', async () => {
    const mutateAsync = vi.fn().mockResolvedValue({});
    const answer = createDeferredPromise<{ snapshotId: string; config: MapState }>();
    useSaveSnapshotMutationMock.mockReturnValue({ mutateAsync, isPending: false });
    useAuthMock.mockReturnValue({ isLoaded: true, isSignedIn: true });
    useMapQueryMock.mockReturnValue({ isLoading: false, error: null, data: mapData() });
    useMapLocalSnapshotsMock.mockReturnValue(localSnapshots({ isDirty: true, createManualSnapshot: vi.fn().mockResolvedValue(undefined) }));
    snapshotsQueryMock.mockReturnValue({
      isPending: false,
      isError: false,
      data: {
        snapshots: [{ snapshotId: 's9', createdAt: '2026-12-08T12:00:00Z', schemaVersion: 1, stateAtSave: 'private', title: 'Metro', description: null, config: TWO_SERIES }],
        page: 1,
        pageSize: 20,
        total: 1,
        hasNextPage: false,
      },
    });
    fetchSnapshotMock.mockReturnValue(answer.promise);

    render(<MapAnalyticsEditorPage mapId="map1" mapState={toggleSecond(TWO_SERIES)} setMapState={vi.fn()} />);
    await screen.findByTestId('map-workspace');
    await chooseMenuItem('Versions');
    const dialog = await screen.findByRole('dialog', { name: 'Versions' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Go back to it' }));
    fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Go back to it' }));
    const busy = await within(dialog).findByRole('button', { name: 'Loading the version…' });

    await act(async () => {
      fireEvent.keyDown(busy, { key: 's', ctrlKey: true });
      await new Promise((resolve) => setTimeout(resolve, 20));
    });
    expect(mutateAsync).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Save', hidden: true })).toBeDisabled();

    await act(async () => answer.resolve({ snapshotId: 's9', config: TWO_SERIES }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Versions' })).toBeNull());
    expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled();
  });

  it('Astra A8: a failed restore leaves Versions open to try again', async () => {
    const toastErrorSpy = vi.spyOn(toast, 'error').mockImplementation(() => 'toast');
    useAuthMock.mockReturnValue({ isLoaded: true, isSignedIn: true });
    useMapQueryMock.mockReturnValue({ isLoading: false, error: null, data: mapData() });
    useMapLocalSnapshotsMock.mockReturnValue(localSnapshots());
    snapshotsQueryMock.mockReturnValue({
      isPending: false,
      isError: false,
      data: {
        snapshots: [{ snapshotId: 's9', createdAt: '2026-12-08T12:00:00Z', schemaVersion: 1, stateAtSave: 'private', title: 'Metro', description: null, config: TWO_SERIES }],
        page: 1,
        pageSize: 20,
        total: 1,
        hasNextPage: false,
      },
    });
    fetchSnapshotMock.mockRejectedValue(new TypeError('Failed to fetch'));

    render(<MapAnalyticsEditorPage mapId="map1" mapState={TWO_SERIES} setMapState={vi.fn()} />);
    await screen.findByTestId('map-workspace');
    await chooseMenuItem('Versions');
    const dialog = await screen.findByRole('dialog', { name: 'Versions' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Go back to it' }));
    await waitFor(() => expect(toastErrorSpy).toHaveBeenCalledWith('Failed to restore version'));
    expect(within(screen.getByRole('dialog', { name: 'Versions' })).getByRole('button', { name: 'Go back to it' })).toBeEnabled();
    toastErrorSpy.mockRestore();
  });
});
