import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useEffect, useState, type ReactNode } from 'react';
import { toast } from 'sonner';
import { AdvancedMapAnalyticsUrlStateSchema } from '@/schemas/advanced-map-analytics';
import { createComparableMapEditorHash } from '@/features/advanced-map-analytics/local-snapshots/map-editor-dirty-state';

const useAuthMock = vi.fn();
const useMapQueryMock = vi.fn();
const useSaveSnapshotMutationMock = vi.fn();
const useMapLocalSnapshotsMock = vi.fn();
const useUploadedMapDatasetPublicGuardMock = vi.fn();
const getLatestLocalMapSnapshotMock = vi.fn();
const workspaceMock = vi.fn();
const workspaceMountMock = vi.fn();
const workspaceUnmountMock = vi.fn();
const ownerConfigModalMock = vi.fn();
const aboutDialogMock = vi.fn();
const saveSnapshotDialogMock = vi.fn();
const localSnapshotsModalMock = vi.fn();
const navigateMock = vi.fn();
const useBlockerMock = vi.fn();
const updateMapDescriptionMock = vi.fn();
const mapEditorDraftByMapId = new Map<string, { mapDescription: string; updatedAt: string | null }>();

vi.mock('@/lib/auth', () => ({
  useAuth: () => useAuthMock(),
  AuthSignInButton: ({ children }: { children: ReactNode }) => <>{children}</>,
}));

vi.mock('@/features/advanced-map-analytics/hooks/use-advanced-map-analytics', () => ({
  useAdvancedMapAnalyticsMapQuery: (...args: unknown[]) => useMapQueryMock(...args),
  useSaveAdvancedMapAnalyticsSnapshotMutation: (...args: unknown[]) => useSaveSnapshotMutationMock(...args),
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
      updateMapDescription: (value: string) => void;
    }) => unknown
  ) => {
    if (!mapEditorDraftByMapId.has(mapId)) {
      mapEditorDraftByMapId.set(mapId, { mapDescription: '', updatedAt: null });
    }

    const draftState = mapEditorDraftByMapId.get(mapId)!;
    return selector({
      mapDescription: draftState.mapDescription,
      updatedAt: draftState.updatedAt,
      updateMapDescription: (value: string) => updateMapDescriptionMock(mapId, value),
    });
  },
}));

vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => navigateMock,
  useBlocker: (...args: unknown[]) => useBlockerMock(...args),
  Link: ({ children, to }: { children: ReactNode; to: string }) => <a href={to}>{children}</a>,
  useCanGoBack: () => false,
}));

vi.mock('./map-analytics-workspace', () => ({
  MapAnalyticsWorkspace: (props: unknown) => {
    workspaceMock(props);
    // Stands for the workspace's own state, such as an open delete confirmation or a pending undo.
    const [hasPendingConfirmation, setHasPendingConfirmation] = useState(false);
    useEffect(() => {
      workspaceMountMock();
      return () => workspaceUnmountMock();
    }, []);
    return (
      <div data-testid="map-workspace">
        <button type="button" onClick={() => setHasPendingConfirmation(true)}>
          Open pending confirmation
        </button>
        {hasPendingConfirmation ? <div role="alertdialog" aria-label="Pending confirmation" /> : null}
      </div>
    );
  },
}));

vi.mock('./map-analytics-owner-config-modal', () => ({
  MapAnalyticsOwnerConfigModal: (props: unknown) => {
    ownerConfigModalMock(props);
    return <div data-testid="owner-config-modal" />;
  },
}));

vi.mock('./map-analytics-about-dialog', () => ({
  MapAnalyticsAboutDialog: (props: unknown) => {
    aboutDialogMock(props);
    return <div data-testid="about-dialog" />;
  },
}));

vi.mock('./map-analytics-save-snapshot-dialog', () => ({
  MapAnalyticsSaveSnapshotDialog: (props: unknown) => {
    saveSnapshotDialogMock(props);
    return <div data-testid="save-snapshot-dialog" />;
  },
}));

vi.mock('./map-analytics-local-snapshots-modal', () => ({
  MapAnalyticsLocalSnapshotsModal: (props: unknown) => {
    localSnapshotsModalMock(props);
    return <div data-testid="local-snapshots-modal" />;
  },
}));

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
    workspaceMock.mockReset();
    workspaceMountMock.mockReset();
    workspaceUnmountMock.mockReset();
    ownerConfigModalMock.mockReset();
    aboutDialogMock.mockReset();
    saveSnapshotDialogMock.mockReset();
    localSnapshotsModalMock.mockReset();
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

    const { MapAnalyticsEditorPage } = await import('./map-analytics-editor-page');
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
    expect(screen.getByTestId('owner-config-modal')).toBeInTheDocument();
    expect(screen.getByTestId('save-snapshot-dialog')).toBeInTheDocument();
    expect(screen.getByTestId('local-snapshots-modal')).toBeInTheDocument();
    expect(workspaceMock).toHaveBeenCalledWith(
      expect.objectContaining({
        mapDescription: '## Saved map description',
        bundledGroupedSeriesData: groupedSeriesData,
        bundledRemoteBaseSeriesHash: expect.any(String),
      })
    );
    expect(ownerConfigModalMock).toHaveBeenCalledWith(
      expect.objectContaining({
        currentPublicId: 'public_abc123',
        mapDescription: '## Saved map description',
        onRequestSaveSnapshot: expect.any(Function),
      })
    );
    expect(aboutDialogMock).toHaveBeenCalledWith(
      expect.objectContaining({
        description: '## Saved map description',
        onSave: expect.any(Function),
      })
    );
  });

  it('shows sign-in gate when unauthenticated', async () => {
    useAuthMock.mockReturnValue({ isLoaded: true, isSignedIn: false });
    useMapQueryMock.mockReturnValue({ isLoading: false, error: null, data: null });

    const { MapAnalyticsEditorPage } = await import('./map-analytics-editor-page');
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

    const { MapAnalyticsEditorPage } = await import('./map-analytics-editor-page');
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
    expect(screen.getByRole('link', { name: 'Go to Maps' })).toHaveAttribute('href', '/maps/editor');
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

    const { MapAnalyticsEditorPage } = await import('./map-analytics-editor-page');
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

    const { MapAnalyticsEditorPage } = await import('./map-analytics-editor-page');
    render(<MapAnalyticsEditorPage mapId="map1" mapState={providedMapState} setMapState={setMapState} />);

    await waitFor(() => {
      expect(setMapState).toHaveBeenCalledWith(lastSnapshotConfig);
    });
    expect(getLatestLocalMapSnapshotMock).toHaveBeenCalledWith(JSON.stringify(['alice', 'map1']));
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

    const { MapAnalyticsEditorPage } = await import('./map-analytics-editor-page');
    render(<MapAnalyticsEditorPage mapId="map1" mapState={urlMapState} setMapState={vi.fn()} />);

    await waitFor(() => {
      expect(setBaselineFromHash).toHaveBeenCalledWith(expectedServerBaselineHash);
      expect(workspaceMock).toHaveBeenCalledWith(
        expect.objectContaining({
          hasPendingChanges: false,
        })
      );
    });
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
        title: mapId === 'map1' ? 'Map one' : 'Map two',
        description: null,
        state: 'private',
        lastSnapshot: {
          config: mapId === 'map1' ? firstSnapshotConfig : secondSnapshotConfig,
        },
      },
    }));

    const { MapAnalyticsEditorPage } = await import('./map-analytics-editor-page');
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

    const { MapAnalyticsEditorPage } = await import('./map-analytics-editor-page');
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

    await waitFor(() => {
      expect(workspaceUnmountMock).toHaveBeenCalledTimes(1);
    });
    expect(workspaceMountMock).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole('alertdialog', { name: 'Pending confirmation' })).not.toBeInTheDocument();
  });

  it('loads latest local snapshot when URL state is absent and local is newer than server', async () => {
    const setMapState = vi.fn();
    const localMapState = AdvancedMapAnalyticsUrlStateSchema.parse({ mapName: 'Local draft' });
    const serverMapState = AdvancedMapAnalyticsUrlStateSchema.parse({ mapName: 'Server snapshot' });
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

    const { MapAnalyticsEditorPage } = await import('./map-analytics-editor-page');
    render(
      <MapAnalyticsEditorPage
        mapId="map1"
        mapState={AdvancedMapAnalyticsUrlStateSchema.parse({})}
        setMapState={setMapState}
      />
    );

    await waitFor(() => {
      expect(setMapState).toHaveBeenCalledWith(localMapState);
    });
    await waitFor(() => {
      expect(workspaceMock).toHaveBeenCalledWith(
        expect.objectContaining({
          mapDescription: 'Local description',
          hasPendingChanges: true,
        })
      );
    });
  });

  it('loads server snapshot when URL state is absent and server is newer or equal', async () => {
    const setMapState = vi.fn();
    const localMapState = AdvancedMapAnalyticsUrlStateSchema.parse({ mapName: 'Local draft' });
    const serverMapState = AdvancedMapAnalyticsUrlStateSchema.parse({ mapName: 'Server snapshot' });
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

    const { MapAnalyticsEditorPage } = await import('./map-analytics-editor-page');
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

    const { MapAnalyticsEditorPage } = await import('./map-analytics-editor-page');
    render(
      <MapAnalyticsEditorPage
        mapId="map1"
        mapState={AdvancedMapAnalyticsUrlStateSchema.parse({})}
        setMapState={setMapState}
      />
    );

    expect(workspaceMock).toHaveBeenCalledWith(
      expect.objectContaining({
        hasPendingChanges: false,
      })
    );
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
      expect(workspaceMock).toHaveBeenCalledWith(
        expect.objectContaining({
          hasPendingChanges: true,
        })
      );
    });
  });

  it('navigates to maps editor list when delete succeeds', async () => {
    const setMapState = vi.fn();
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

    const { MapAnalyticsEditorPage } = await import('./map-analytics-editor-page');
    render(
      <MapAnalyticsEditorPage
        mapId="map1"
        mapState={AdvancedMapAnalyticsUrlStateSchema.parse({})}
        setMapState={setMapState}
      />
    );

    await waitFor(() => {
      expect(setMapState).toHaveBeenCalled();
    });

    const modalProps = ownerConfigModalMock.mock.calls[0]?.[0] as { onDeleted: () => void } | undefined;
    expect(modalProps).toBeDefined();
    act(() => {
      modalProps?.onDeleted();
    });

    // The tests' Lingui reads English.
    expect(navigateMock).toHaveBeenCalledWith({ to: '/maps/editor', search: { lang: 'en' }, replace: true });
  });

  it('heads the panel with the way back, the visibility and the public map, from the saved map', async () => {
    useAuthMock.mockReturnValue({ isLoaded: true, isSignedIn: true });
    useMapQueryMock.mockReturnValue({
      isLoading: false,
      error: null,
      data: {
        publicId: 'Xk3pQm81Ra',
        title: 'Metro',
        description: null,
        state: 'public',
        lastSnapshot: {
          config: AdvancedMapAnalyticsUrlStateSchema.parse({ mapName: 'Metro draft' }),
        },
      },
    });

    const { MapAnalyticsEditorPage } = await import('./map-analytics-editor-page');
    const { MapEditorHeadRow, MapEditorSeriesLink } = await import('./map-editor-head-row');
    render(
      <MapAnalyticsEditorPage
        mapId="map1"
        mapState={AdvancedMapAnalyticsUrlStateSchema.parse({})}
        setMapState={vi.fn()}
      />
    );

    await waitFor(() => {
      expect(workspaceMock).toHaveBeenCalled();
    });
    type Element = { type: unknown; props: unknown };
    const { panelHead, seriesFooter } = workspaceMock.mock.lastCall?.[0] as { panelHead: Element; seriesFooter: Element };
    expect(panelHead.type).toBe(MapEditorHeadRow);
    expect(panelHead.props).toEqual({ visibility: 'public', publicId: 'Xk3pQm81Ra', title: 'Metro' });
    // „Toate seriile tale de date” under the map's series, remembering this map.
    expect(seriesFooter.type).toBe(MapEditorSeriesLink);
    expect(seriesFooter.props).toEqual({ mapId: 'map1' });
  });

  it('opens About this map from the workspace and saves the title and the description', async () => {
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
    mapEditorDraftByMapId.set('map1', { mapDescription: 'Old text', updatedAt: null });
    const mapState = AdvancedMapAnalyticsUrlStateSchema.parse({ mapName: 'Map one' });
    const setMapState = vi.fn();

    const { MapAnalyticsEditorPage } = await import('./map-analytics-editor-page');
    render(<MapAnalyticsEditorPage mapId="map1" mapState={mapState} setMapState={setMapState} />);

    const lastAboutProps = () =>
      aboutDialogMock.mock.lastCall?.[0] as {
        open: boolean;
        title: string;
        description: string;
        onSave: (input: { title: string; description: string }) => void;
      };
    await waitFor(() => expect(lastAboutProps()).toMatchObject({ open: false, title: 'Map one', description: 'Old text' }));
    const workspaceProps = workspaceMock.mock.lastCall?.[0] as { onOpenAboutDialog?: () => void };
    act(() => workspaceProps.onOpenAboutDialog?.());
    expect(lastAboutProps().open).toBe(true);
    expect(ownerConfigModalMock.mock.lastCall?.[0]).toMatchObject({ open: false });

    setMapState.mockClear();
    act(() => lastAboutProps().onSave({ title: 'Renamed map', description: 'New text' }));

    expect(updateMapDescriptionMock).toHaveBeenCalledWith('map1', 'New text');
    const nameUpdater = setMapState.mock.lastCall?.[0] as (state: typeof mapState) => typeof mapState;
    expect(nameUpdater(mapState).mapName).toBe('Renamed map');
    expect(lastAboutProps().open).toBe(false);
  });

  it('writes only the field that changed when About this map saves', async () => {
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
    mapEditorDraftByMapId.set('map1', { mapDescription: 'Old text', updatedAt: null });
    const mapState = AdvancedMapAnalyticsUrlStateSchema.parse({ mapName: 'Map one' });
    const setMapState = vi.fn();

    const { MapAnalyticsEditorPage } = await import('./map-analytics-editor-page');
    render(<MapAnalyticsEditorPage mapId="map1" mapState={mapState} setMapState={setMapState} />);
    await waitFor(() => expect(aboutDialogMock).toHaveBeenCalled());

    setMapState.mockClear();
    updateMapDescriptionMock.mockClear();
    const aboutProps = aboutDialogMock.mock.lastCall?.[0] as {
      title: string;
      description: string;
      onSave: (input: { title: string; description: string }) => void;
    };
    act(() => aboutProps.onSave({ title: aboutProps.title, description: aboutProps.description }));

    expect(setMapState).not.toHaveBeenCalled();
    expect(updateMapDescriptionMock).not.toHaveBeenCalled();
  });

  it('sets the county boundaries from Map settings', async () => {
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
    const mapState = AdvancedMapAnalyticsUrlStateSchema.parse({ mapName: 'Map one' });
    const setMapState = vi.fn();

    const { MapAnalyticsEditorPage } = await import('./map-analytics-editor-page');
    render(<MapAnalyticsEditorPage mapId="map1" mapState={mapState} setMapState={setMapState} />);
    await waitFor(() => expect(ownerConfigModalMock).toHaveBeenCalled());

    setMapState.mockClear();
    const modalProps = ownerConfigModalMock.mock.lastCall?.[0] as {
      onCountyBoundariesEnabledChange: (enabled: boolean) => void;
    };
    act(() => modalProps.onCountyBoundariesEnabledChange(false));

    const updater = setMapState.mock.lastCall?.[0] as (state: typeof mapState) => typeof mapState;
    const nextState = updater(mapState);
    expect(nextState.mapLayers.countyBoundaries).toBe(false);
    expect({ ...nextState, mapLayers: mapState.mapLayers }).toEqual(mapState);
  });

  it('passes dirty and local snapshots state to workspace controls', async () => {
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
      snapshots: [{ id: 1 }, { id: 2 }],
      isLoading: false,
      isDirty: true,
      createManualSnapshot: vi.fn(),
      restoreSnapshot: vi.fn(),
      deleteSnapshot: vi.fn(),
      clearSnapshots: vi.fn(),
      markCurrentAsSaved: vi.fn(),
      setBaselineFromHash: vi.fn(),
    });

    const { MapAnalyticsEditorPage } = await import('./map-analytics-editor-page');
    render(
      <MapAnalyticsEditorPage
        mapId="map1"
        mapState={AdvancedMapAnalyticsUrlStateSchema.parse({})}
        setMapState={vi.fn()}
      />
    );

    await waitFor(() => {
      expect(workspaceMock).toHaveBeenCalledWith(
        expect.objectContaining({
          hasPendingChanges: true,
          localSnapshotCount: 2,
        })
      );
    });
  });

  it('does not reset server baseline when restoring a local snapshot', async () => {
    const setMapState = vi.fn();
    const setBaselineFromHash = vi.fn();
    const restoredMapState = AdvancedMapAnalyticsUrlStateSchema.parse({ mapName: 'Restored local' });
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
          config: AdvancedMapAnalyticsUrlStateSchema.parse({ mapName: 'Server snapshot' }),
        },
      },
    });
    useMapLocalSnapshotsMock.mockReturnValue({
      snapshots: [{ id: 1 }],
      isLoading: false,
      isDirty: true,
      createManualSnapshot: vi.fn(),
      restoreSnapshot: vi.fn().mockResolvedValue({
        id: 1,
        mapId: 'map1',
        createdAt: '2026-03-03T10:10:00.000Z',
        updatedAt: '2026-03-03T10:10:00.000Z',
        source: 'manual',
        description: null,
        stateAtSave: 'private',
        mapState: restoredMapState,
        mapDescription: 'Restored description',
        comparableHash: 'local_hash',
      }),
      deleteSnapshot: vi.fn(),
      clearSnapshots: vi.fn(),
      markCurrentAsSaved: vi.fn(),
      setBaselineFromHash,
    });

    const { MapAnalyticsEditorPage } = await import('./map-analytics-editor-page');
    render(
      <MapAnalyticsEditorPage
        mapId="map1"
        mapState={AdvancedMapAnalyticsUrlStateSchema.parse({})}
        setMapState={setMapState}
      />
    );

    await waitFor(() => {
      expect(setBaselineFromHash).toHaveBeenCalledTimes(1);
    });

    const localSnapshotsModalProps = localSnapshotsModalMock.mock.calls[0]?.[0] as
      | { onLoad: (snapshotId: number) => Promise<void> }
      | undefined;
    expect(localSnapshotsModalProps).toBeDefined();
    await act(async () => {
      await localSnapshotsModalProps?.onLoad(1);
    });

    expect(setMapState).toHaveBeenCalledWith(restoredMapState);
    expect(setBaselineFromHash).toHaveBeenCalledTimes(1);
  });

  it('keeps export backup best-effort when local snapshot creation fails', async () => {
    const setMapState = vi.fn();
    const createManualSnapshot = vi.fn().mockRejectedValue(new Error('indexeddb unavailable'));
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
      isDirty: false,
      createManualSnapshot,
      restoreSnapshot: vi.fn(),
      deleteSnapshot: vi.fn(),
      clearSnapshots: vi.fn(),
      markCurrentAsSaved: vi.fn(),
      setBaselineFromHash: vi.fn(),
    });

    const { MapAnalyticsEditorPage } = await import('./map-analytics-editor-page');
    render(
      <MapAnalyticsEditorPage
        mapId="map1"
        mapState={AdvancedMapAnalyticsUrlStateSchema.parse({})}
        setMapState={setMapState}
      />
    );

    await waitFor(() => {
      expect(setMapState).toHaveBeenCalled();
    });

    const workspaceProps = workspaceMock.mock.calls[0]?.[0] as
      | { onBeforeExportConfig?: () => Promise<void> }
      | undefined;
    const ownerModalProps = ownerConfigModalMock.mock.calls[0]?.[0] as
      | { onBeforeExportConfig?: () => Promise<void> }
      | undefined;
    expect(workspaceProps?.onBeforeExportConfig).toBeTypeOf('function');
    expect(ownerModalProps?.onBeforeExportConfig).toBeTypeOf('function');

    await expect(workspaceProps?.onBeforeExportConfig?.()).resolves.toBeUndefined();
    await expect(ownerModalProps?.onBeforeExportConfig?.()).resolves.toBeUndefined();
    expect(createManualSnapshot).toHaveBeenCalledTimes(2);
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

    const { MapAnalyticsEditorPage } = await import('./map-analytics-editor-page');
    render(
      <MapAnalyticsEditorPage
        mapId="map1"
        mapState={AdvancedMapAnalyticsUrlStateSchema.parse({})}
        setMapState={vi.fn()}
      />
    );

    await waitFor(() => {
      expect(screen.getByText('Leave without saving?')).toBeInTheDocument();
    });

    act(() => {
      screen.getByText('Stay here').click();
    });
    expect(resetMock).toHaveBeenCalled();

    act(() => {
      screen.getByText('Leave without saving').click();
    });
    expect(proceedMock).toHaveBeenCalled();
  });

  it('bypasses the unsaved changes blocker after delete succeeds', async () => {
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

    const { MapAnalyticsEditorPage } = await import('./map-analytics-editor-page');
    render(
      <MapAnalyticsEditorPage
        mapId="map1"
        mapState={AdvancedMapAnalyticsUrlStateSchema.parse({})}
        setMapState={vi.fn()}
      />
    );

    const blockerOptions = useBlockerMock.mock.calls[0]?.[0] as
      | {
          shouldBlockFn: (args: {
            current: { pathname: string };
            next: { pathname: string };
          }) => boolean;
        }
      | undefined;
    expect(blockerOptions?.shouldBlockFn({
      current: { pathname: '/maps/editor/map1' },
      next: { pathname: '/maps/editor' },
    })).toBe(true);

    const ownerModalProps = ownerConfigModalMock.mock.calls[0]?.[0] as
      | { onDeleted: () => void }
      | undefined;
    ownerModalProps?.onDeleted();

    expect(navigateMock).toHaveBeenCalledWith({ to: '/maps/editor', search: { lang: 'en' }, replace: true });
    expect(blockerOptions?.shouldBlockFn({
      current: { pathname: '/maps/editor/map1' },
      next: { pathname: '/maps/editor' },
    })).toBe(false);
  });

  async function saveThroughDialog({
    visibility,
    blockingMessage = null,
  }: {
    visibility: 'private' | 'public';
    blockingMessage?: string | null;
  }) {
    const mutateAsync = vi.fn().mockResolvedValue({});
    const createManualSnapshot = vi.fn().mockResolvedValue(undefined);
    useSaveSnapshotMutationMock.mockReturnValue({ mutateAsync, isPending: false });
    useMapLocalSnapshotsMock.mockReturnValue({
      snapshots: [],
      isLoading: false,
      isDirty: true,
      createManualSnapshot,
      restoreSnapshot: vi.fn(),
      deleteSnapshot: vi.fn(),
      clearSnapshots: vi.fn(),
      markCurrentAsSaved: vi.fn(),
      setBaselineFromHash: vi.fn(),
    });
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

    const { MapAnalyticsEditorPage } = await import('./map-analytics-editor-page');
    render(
      <MapAnalyticsEditorPage
        mapId="map1"
        mapState={AdvancedMapAnalyticsUrlStateSchema.parse({ mapName: 'Map one' })}
        setMapState={vi.fn()}
      />
    );

    const dialogProps = saveSnapshotDialogMock.mock.lastCall?.[0] as
      | { onConfirm: (input: { description: string | null }) => Promise<void> }
      | undefined;
    expect(dialogProps).toBeDefined();
    await act(async () => {
      await dialogProps?.onConfirm({ description: 'checkpoint' });
    });

    return { mutateAsync, createManualSnapshot };
  }

  it.each(['private', 'public'] as const)(
    'saves a %s map without sending a visibility and records the current visibility locally',
    async (visibility) => {
      const { mutateAsync, createManualSnapshot } = await saveThroughDialog({ visibility });

      expect(mutateAsync).toHaveBeenCalledTimes(1);
      const saveInput = mutateAsync.mock.calls[0]?.[0] as Record<string, unknown>;
      expect(saveInput).toEqual(
        expect.objectContaining({
          mapId: 'map1',
          title: 'Map one',
          description: 'checkpoint',
          mapPatch: { description: null },
        })
      );
      expect(saveInput).not.toHaveProperty('stateAtSave');
      expect(saveInput).not.toHaveProperty('mapPatch.state');
      expect(createManualSnapshot).toHaveBeenCalledWith({
        description: 'checkpoint',
        stateAtSave: visibility,
      });
    }
  );

  it('still saves a private map that uses a private dataset', async () => {
    const { mutateAsync } = await saveThroughDialog({
      visibility: 'private',
      blockingMessage: 'Public maps can use only unlisted or public datasets.',
    });

    expect(mutateAsync).toHaveBeenCalledTimes(1);
  });

  it('does not save a public map that uses a private dataset', async () => {
    const toastErrorSpy = vi.spyOn(toast, 'error').mockImplementation(() => 'toast');

    const { mutateAsync, createManualSnapshot } = await saveThroughDialog({
      visibility: 'public',
      blockingMessage: 'Public maps can use only unlisted or public datasets.',
    });

    expect(toastErrorSpy).toHaveBeenCalledWith('Public maps can use only unlisted or public datasets.');
    expect(mutateAsync).not.toHaveBeenCalled();
    expect(createManualSnapshot).not.toHaveBeenCalled();
    toastErrorSpy.mockRestore();
  });
});
