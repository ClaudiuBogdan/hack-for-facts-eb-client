import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useBlocker, useNavigate } from '@tanstack/react-router';
import { toast } from 'sonner';
import { LoadingSpinner } from '@/components/ui/LoadingSpinner';
import { Analytics } from '@/lib/analytics';
import { isAuthRequired } from '@/lib/api/auth-required';
import { useAuth } from '@/lib/auth';
import { slugify } from '@/lib/utils';
import { type AdvancedMapAnalyticsUrlState } from '@/schemas/advanced-map-analytics';
import { MapAnalyticsWorkspace } from '@/features/advanced-map-analytics/components/map-analytics-workspace';
import { MapsSignInScene } from '@/features/advanced-map-analytics/components/maps-sign-in-scene';
import { MapsFailedScene, MapsMissingScene } from '@/features/advanced-map-analytics/components/maps-state-scenes';
import { MapEditorBar } from '@/features/advanced-map-analytics/components/map-editor-bar';
import { MapDetailsSheet } from '@/features/advanced-map-analytics/components/map-details-sheet';
import { MapEditorVersionsDialog } from '@/features/advanced-map-analytics/components/map-editor-versions-dialog';
import { ConfirmDeleteDialog } from '@/features/maps-hub/components/confirm-delete-dialog';
import type { SaveState } from '@/features/maps-hub/components/maps-parts';
import { clearPrivateLocks } from '@/features/maps-hub/data/private-lock';
import { sayVisibilityRefused } from '@/features/maps-hub/data/visibility-refusal';
import { useMapsLangSearch } from '@/features/maps-hub/navigation/maps-search';
import { commitFocusedField } from '@/features/maps-hub/utils/commit-focused-field';
import { isUntitledMap } from '@/features/maps-hub/utils/maps-format';
import { SeriesLeaveDialog } from '@/features/advanced-map-datasets/components/series-leave-dialog';
import { useSeriesShortcuts } from '@/features/advanced-map-datasets/hooks/use-series-shortcuts';
import { getAdvancedMapDatasetCopyTitle } from '@/features/advanced-map-datasets/utils/clone-draft';
import {
  fetchAdvancedMapAnalyticsSnapshotForRestore,
  useAdvancedMapAnalyticsMapQuery,
  useDeleteAdvancedMapAnalyticsMapMutation,
  useSaveAdvancedMapAnalyticsSnapshotMutation,
  useUpdateAdvancedMapAnalyticsMapMutation,
} from '@/features/advanced-map-analytics/hooks/use-advanced-map-analytics';
import type { AdvancedMapAnalyticsApiError } from '@/features/advanced-map-analytics/api/advanced-map-analytics-api';
import type { AdvancedMapAnalyticsVisibility } from '@/features/advanced-map-analytics/api/schemas';
import { useMapLocalSnapshots } from '@/features/advanced-map-analytics/hooks/use-map-local-snapshots';
import { useMapEditorInitialState, withMapTitle } from '@/features/advanced-map-analytics/hooks/use-map-editor-initial-state';
import { deleteAutoLocalMapSnapshotsAfter } from '@/features/advanced-map-analytics/local-snapshots/local-map-snapshots-db';
import { useMapStateHistory } from '@/features/advanced-map-analytics/hooks/use-map-state-history';
import { useMapEditorDraftStore } from '@/features/advanced-map-analytics/store/map-editor-draft-store';
import { createComparableMapEditorPayload } from '@/features/advanced-map-analytics/local-snapshots/map-editor-dirty-state';
import { createMapCloneHandoff } from '@/features/advanced-map-analytics/store/map-clone-handoff';
import {
  createMapConfigTransferEnvelope,
  parseMapConfigTransferInput,
  type ImportedMapConfig,
} from '@/features/advanced-map-analytics/store/map-config-transfer';
import { getRemoteGroupedSeriesHash } from '@/lib/map-series/grouped-series-request';
import { useUploadedMapDatasetPublicGuard } from '@/features/advanced-map-analytics/hooks/use-uploaded-map-dataset-public-guard';
import {
  readMapEditorViewportRestore,
  writeMapEditorViewportRestore,
} from '@/features/advanced-map-analytics/map-editor-viewport-restore';
import type { PublicMapViewport } from '@/features/advanced-map-analytics/hooks/use-public-map-viewport';
import { t } from '@lingui/core/macro';

interface MapAnalyticsEditorPageProps {
  mapId: string;
  mapState: AdvancedMapAnalyticsUrlState;
  setMapState: (
    updater:
      | AdvancedMapAnalyticsUrlState
      | ((previousState: AdvancedMapAnalyticsUrlState) => AdvancedMapAnalyticsUrlState)
  ) => void;
}

/** What a leave would lose: the map's parts that differ from its saved version, and the description (at least one). */
function countMapChanges(
  saved: AdvancedMapAnalyticsUrlState,
  savedDescription: string,
  current: AdvancedMapAnalyticsUrlState,
  description: string
): number {
  const before = createComparableMapEditorPayload(saved, savedDescription.trim()).mapState as Record<string, unknown>;
  const after = createComparableMapEditorPayload(current, description.trim()).mapState as Record<string, unknown>;
  const keys = new Set([...Object.keys(before), ...Object.keys(after)]);
  const parts = [...keys].filter((key) => JSON.stringify(before[key]) !== JSON.stringify(after[key])).length;
  return Math.max(1, parts + (savedDescription.trim() === description.trim() ? 0 : 1));
}

/** The public map's full address, for copying; the path alone where there is no window. */
function publicMapUrl(publicId: string): string {
  const path = `/maps/public/${encodeURIComponent(publicId)}`;
  return typeof window === 'undefined' ? path : `${window.location.origin}${path}`;
}

function downloadJson(name: string, value: unknown) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(value, null, 2)], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

export function MapAnalyticsEditorPage({ mapId, mapState, setMapState: writeMapState }: Readonly<MapAnalyticsEditorPageProps>) {
  const { isLoaded, isSignedIn, user } = useAuth();
  const snapshotKey = JSON.stringify([user?.id ?? null, mapId]);
  const navigate = useNavigate({ from: '/maps/editor/$mapId' });
  const lang = useMapsLangSearch();
  const [isDetailsOpen, setIsDetailsOpen] = useState(false);
  const [isVersionsOpen, setIsVersionsOpen] = useState(false);
  const [isDeleteConfirmOpen, setIsDeleteConfirmOpen] = useState(false);
  // Once a delete is asked for, the map is not read again: its address answers 404 from then on.
  const [isDeleting, setIsDeleting] = useState(false);
  // Save refused an untitled map: Detalii opens on the title, with why.
  const [titleError, setTitleError] = useState(false);
  const [isInitialStateResolved, setIsInitialStateResolved] = useState(false);
  const skipUnsavedChangesBlockerRef = useRef(false);
  const mapDescriptionDraft = useMapEditorDraftStore(mapId, (state) => state.mapDescription);
  const draftUpdatedAt = useMapEditorDraftStore(mapId, (state) => state.updatedAt);
  const draftOpenedTitle = useMapEditorDraftStore(mapId, (state) => state.openedTitle);
  const setDraftOpenedTitle = useMapEditorDraftStore(mapId, (state) => state.setOpenedTitle);
  const writeMapDescription = useMapEditorDraftStore(mapId, (state) => state.updateMapDescription);
  const clearDraft = useMapEditorDraftStore(mapId, (state) => state.clearDraft);
  // Once the page has gone, nothing more is written to the map it showed: a late restore, a clipboard read that ends
  // after the author left (the workspace writes through these too), nothing re-creates or overwrites that map's draft.
  const aliveRef = useRef(true);
  useEffect(() => {
    aliveRef.current = true;
    return () => {
      aliveRef.current = false;
    };
  }, []);
  const setMapState = useCallback<MapAnalyticsEditorPageProps['setMapState']>(
    (next) => {
      if (aliveRef.current) writeMapState(next);
    },
    [writeMapState]
  );
  const setMapDescriptionDraft = useCallback(
    (next: string) => {
      if (aliveRef.current) writeMapDescription(next);
    },
    [writeMapDescription]
  );
  const history = useMapStateHistory(mapState, setMapState);
  const { clear: clearHistory, setMapState: setMapStateWithUndo } = history;

  const mapQuery = useAdvancedMapAnalyticsMapQuery(mapId, isLoaded && isSignedIn && !isDeleting);
  const saveSnapshotMutation = useSaveAdvancedMapAnalyticsSnapshotMutation();
  const updateMapMutation = useUpdateAdvancedMapAnalyticsMapMutation();
  const deleteMapMutation = useDeleteAdvancedMapAnalyticsMapMutation();
  const {
    blockingMessage: uploadedDatasetPublicBlockingMessage,
  } = useUploadedMapDatasetPublicGuard(mapState.series, isLoaded && isSignedIn);
  const {
    snapshots: localSnapshots,
    isDirty,
    createManualSnapshot,
    restoreSnapshot,
    markCurrentAsSaved,
    setBaselineFromHash,
    refreshSnapshots,
  } = useMapLocalSnapshots({
    mapId: snapshotKey,
    mapState,
    mapDescription: mapDescriptionDraft,
    currentVisibility: mapQuery.data?.state ?? 'private',
    openedTitle: draftOpenedTitle,
    enabled: isLoaded && isSignedIn && Boolean(mapQuery.data),
    isBaselineReady: isInitialStateResolved,
  });

  // The leave check reads it after the focused field has committed, a render later than its closure.
  const isDirtyRef = useRef(isDirty);
  useEffect(() => {
    isDirtyRef.current = isDirty;
  });

  const blocker = useBlocker({
    shouldBlockFn: async ({ current, next }) => {
      if (skipUnsavedChangesBlockerRef.current) {
        skipUnsavedChangesBlockerRef.current = false;
        return false;
      }
      if (next.pathname === current.pathname) {
        return false;
      }

      const focused = document.activeElement;
      await commitFocusedField();
      const blocks = isDirtyRef.current;
      // The dialog gives the focus back to what had it as it opened: the back link (or the control) the author used.
      if (blocks && focused instanceof HTMLElement) {
        focused.focus();
      }
      return blocks;
    },
    withResolver: true,
    enableBeforeUnload: false,
  });

  // „Pleacă fără să salvezi”, as on the series page: once the page has gone, the tab's draft and the automatic local
  // versions after the saved one go too (the author's own versions stay), so the next visit opens the saved map.
  const forgetOnLeaveRef = useRef<{ readonly savedAt: string | undefined } | null>(null);
  useEffect(() => {
    const forget = forgetOnLeaveRef;
    return () => {
      const leave = forget.current;
      if (!leave) return;
      forget.current = null;
      clearDraft();
      void deleteAutoLocalMapSnapshotsAfter(snapshotKey, leave.savedAt).catch(() => undefined);
    };
  }, [clearDraft, snapshotKey]);

  // A load replaces the map: nothing before it can be undone.
  const loadMapState = useCallback<MapAnalyticsEditorPageProps['setMapState']>((next) => {
    clearHistory();
    setMapState(next);
  }, [clearHistory, setMapState]);

  useMapEditorInitialState({
    mapId: snapshotKey,
    mapQueryData: mapQuery.data,
    isMapQueryFetching: mapQuery.isFetching,
    draftMapState: mapState,
    draftMapDescription: mapDescriptionDraft,
    draftUpdatedAt,
    draftOpenedTitle,
    isLoaded,
    isSignedIn,
    setMapState: loadMapState,
    setBaselineFromHash,
    setMapDescriptionDraft,
    setIsInitialStateResolved,
    setDraftOpenedTitle,
  });

  // Another map in the same page (history): nothing of the previous one may be undone into it.
  useEffect(() => {
    clearHistory();
    setIsDetailsOpen(false);
    setIsVersionsOpen(false);
    setIsDeleteConfirmOpen(false);
    setIsDeleting(false);
    setTitleError(false);
  }, [clearHistory, mapId]);

  const viewportRestore = useMemo(() => readMapEditorViewportRestore(mapId), [mapId]);
  const handleMapViewportChange = useCallback(
    (nextViewport: PublicMapViewport) => {
      writeMapEditorViewportRestore(mapId, nextViewport);
    },
    [mapId]
  );

  const forbiddenError = useMemo(() => {
    if (!mapQuery.error) {
      return null;
    }

    const error = mapQuery.error as AdvancedMapAnalyticsApiError;
    return error.status === 403 ? error : null;
  }, [mapQuery.error]);

  const bundledRemoteBaseSeriesHash = useMemo(() => {
    if (!mapQuery.data) {
      return undefined;
    }

    return getRemoteGroupedSeriesHash(mapQuery.data.lastSnapshot.config.series);
  }, [mapQuery.data]);

  const hasPendingChanges = isInitialStateResolved && isDirty;
  // The server names a map nobody titled „Untitled map": that is no title.
  const typedTitle = isUntitledMap(mapState.mapName) ? '' : mapState.mapName.trim();
  const title = typedTitle || t`Untitled map`;

  // Back to the saved map (an undo, or the same text typed again): the automatic versions after the saved one go, as
  // with „Pleacă fără să salvezi”, so a fresh tab opens the saved map. After a save in this page, only those after it.
  const savedAtRef = useRef<string | undefined>(undefined);
  const wasDirtyRef = useRef(false);
  const savedSnapshotAt = mapQuery.data?.lastSnapshot.createdAt;
  useEffect(() => {
    const wasDirty = wasDirtyRef.current;
    wasDirtyRef.current = hasPendingChanges;
    if (wasDirty && !hasPendingChanges) {
      // Then Versiuni lists what is left.
      void deleteAutoLocalMapSnapshotsAfter(snapshotKey, savedAtRef.current ?? savedSnapshotAt)
        .then(() => refreshSnapshots())
        .catch(() => undefined);
    }
  }, [hasPendingChanges, refreshSnapshots, savedSnapshotAt, snapshotKey]);

  // What a save reads after the focused field has committed: the render after it, not the one that started the save.
  const savingRef = useRef(false);
  // A version being restored (Versiuni waits for it): Save is off until it is in.
  const restoringRef = useRef(false);
  const [isRestoring, setIsRestoring] = useState(false);
  // Each restore's turn: closing Versiuni abandons the one on its way, and its late answer is then ignored.
  const restoreTurnRef = useRef(0);
  const whileRestoring = async (restore: (isCurrent: () => boolean) => Promise<boolean>): Promise<boolean> => {
    const turn = (restoreTurnRef.current += 1);
    restoringRef.current = true;
    setIsRestoring(true);
    try {
      return await restore(() => aliveRef.current && turn === restoreTurnRef.current);
    } finally {
      if (turn === restoreTurnRef.current) {
        restoringRef.current = false;
        setIsRestoring(false);
      }
    }
  };
  const abandonRestore = () => {
    restoreTurnRef.current += 1;
    restoringRef.current = false;
    setIsRestoring(false);
  };
  const latestRef = useRef({
    mapState,
    mapDescription: mapDescriptionDraft,
    mapData: mapQuery.data,
    hasPendingChanges,
    publicBlockingMessage: uploadedDatasetPublicBlockingMessage,
    createManualSnapshot,
    markCurrentAsSaved,
    saveMap: (): Promise<boolean> => Promise.resolve(false),
  });

  /**
   * Saves at once, with the map's visibility as it is (Detalii changes that on the server). The field being typed in
   * commits first, so what is read is the state after it. True when nothing is left unsaved.
   */
  const saveMap = async (): Promise<boolean> => {
    // Taken before the first await: a second Ctrl+S or click while this one runs does nothing. Nor does a save while
    // a version is on its way: it would keep the map the version is about to replace.
    if (savingRef.current || restoringRef.current) {
      return false;
    }
    savingRef.current = true;
    try {
      await commitFocusedField();
      const now = latestRef.current;
      if (!now.mapData || !now.hasPendingChanges) {
        return true;
      }
      if (isUntitledMap(now.mapState.mapName)) {
        setTitleError(true);
        setIsDetailsOpen(true);
        document.getElementById('map-details-title')?.focus();
        return false;
      }

      const currentVisibility = now.mapData.state;
      if (currentVisibility === 'public' && now.publicBlockingMessage) {
        toast.error(now.publicBlockingMessage);
        return false;
      }

      const trimmedMapDescription = now.mapDescription.trim();
      try {
        await saveSnapshotMutation.mutateAsync({
          mapId,
          mapState: now.mapState,
          title: now.mapState.mapName.trim(),
          description: null,
          mapPatch: {
            description: trimmedMapDescription.length > 0 ? trimmedMapDescription : null,
          },
        });
      } catch (error) {
        if (isAuthRequired(error)) {
          toast.error(t`Sign in again to save. Your changes are still here.`);
        } else {
          toast.error(t`Not saved. Your changes are still here; try again.`, {
            action: { label: t`Try again`, onClick: () => void latestRef.current.saveMap() },
          });
        }
        return false;
      }
      // The saved title is the one the map now opens under (a title typed after it is a change), and automatic
      // versions written from now on are after the save.
      setDraftOpenedTitle(now.mapState.mapName.trim());
      savedAtRef.current = new Date().toISOString();
      try {
        await now.createManualSnapshot({
          description: null,
          stateAtSave: currentVisibility,
        });
      } catch {
        // Local snapshot failure is non-fatal — server save already succeeded
      }
      now.markCurrentAsSaved();
      toast.success(t`The map is saved`);
      return true;
    } finally {
      savingRef.current = false;
    }
  };
  const requestSaveSnapshot = () => void saveMap();

  useEffect(() => {
    latestRef.current = {
      mapState,
      mapDescription: mapDescriptionDraft,
      mapData: mapQuery.data,
      hasPendingChanges,
      publicBlockingMessage: uploadedDatasetPublicBlockingMessage,
      createManualSnapshot,
      markCurrentAsSaved,
      saveMap,
    };
  });

  useSeriesShortcuts({ onSave: requestSaveSnapshot, onUndo: history.undo, onRedo: history.redo });

  const handleApplyImportedConfig = useCallback(async (nextConfig: ImportedMapConfig) => {
    if (mapQuery.data) {
      try {
        await createManualSnapshot({
          description: t`Backup before config import`,
          stateAtSave: mapQuery.data.state,
        });
      } catch {
        // Best-effort backup. Import should still continue when local snapshots fail.
      }
    }

    clearHistory();
    setMapState(nextConfig.mapState);
    setMapDescriptionDraft(nextConfig.mapDescription);
    toast.success(t`Map configuration imported`);
  }, [clearHistory, createManualSnapshot, mapQuery.data, setMapDescriptionDraft, setMapState]);

  const importConfigFile = async (file: File) => {
    let importedConfig: ImportedMapConfig | null;
    try {
      importedConfig = parseMapConfigTransferInput(JSON.parse(await file.text()) as unknown);
    } catch {
      toast.error(t`Failed to import configuration file`);
      return;
    }
    if (!importedConfig) {
      toast.error(t`Invalid map configuration`);
      return;
    }
    await handleApplyImportedConfig(importedConfig);
  };

  const handleBeforeExportConfig = useCallback(async () => {
    if (!mapQuery.data) {
      return;
    }

    try {
      await createManualSnapshot({
        description: t`Backup before config export`,
        stateAtSave: mapQuery.data.state,
      });
    } catch {
      // Best-effort backup. Export should still continue when local snapshots fail.
    }
  }, [createManualSnapshot, mapQuery.data]);

  const exportConfig = async () => {
    await handleBeforeExportConfig();
    try {
      const stamp = new Date().toISOString().replace(/[:.]/g, '-');
      downloadJson(
        `map-config-${slugify(mapState.mapName) || 'untitled-map'}-${stamp}.json`,
        createMapConfigTransferEnvelope({ mapState, mapDescription: mapDescriptionDraft })
      );
      toast.success(t`Configuration exported`);
    } catch {
      toast.error(t`Failed to export configuration`);
    }
  };

  const restoredNotice = () => toast.success(t`You're back to the chosen version. Save to keep it.`);

  /** True once the version is in the editor; Versiuni stays open (and the map out of reach) until then. */
  const restoreSavedVersion = (snapshotId: string): Promise<boolean> =>
    whileRestoring(async (isCurrent) => {
      try {
        const snapshot = await fetchAdvancedMapAnalyticsSnapshotForRestore(mapId, snapshotId);
        if (!isCurrent()) {
          return false;
        }
        clearHistory();
        setMapState(snapshot.config);
        restoredNotice();
        return true;
      } catch {
        if (isCurrent()) {
          toast.error(t`Failed to restore version`);
        }
        return false;
      }
    });

  const restoreLocalVersion = (snapshotId: number): Promise<boolean> =>
    whileRestoring(async (isCurrent) => {
      const snapshot = await restoreSnapshot(snapshotId);
      if (!snapshot || !isCurrent()) {
        return false;
      }

      clearHistory();
      setMapState(snapshot.mapState);
      setMapDescriptionDraft(snapshot.mapDescription);
      restoredNotice();
      return true;
    });

  /** „Detalii” records one undo step per visit to the title field; what is typed after it extends that step. */
  const titleStepRef = useRef(false);
  const changeDetails = (patch: Partial<{ title: string; description: string }>) => {
    if (patch.title !== undefined) {
      const mapName = patch.title;
      const write = titleStepRef.current ? setMapState : setMapStateWithUndo;
      titleStepRef.current = true;
      write((previousState) => ({ ...previousState, mapName }));
    }
    if (patch.description !== undefined) {
      setMapDescriptionDraft(patch.description);
    }
  };

  /** Who sees the map changes on the server at once (as in the hub); a refusal is said in words. */
  const changeVisibility = async (state: AdvancedMapAnalyticsVisibility) => {
    const map = mapQuery.data;
    if (!map || updateMapMutation.isPending) {
      return;
    }

    try {
      await updateMapMutation.mutateAsync({ mapId, state });
    } catch (error) {
      await sayVisibilityRefused({
        error,
        state,
        map: { id: mapId, lastSnapshotId: map.lastSnapshotId },
        onOpenSeries: (datasetId) =>
          void navigate({ to: '/maps/datasets/$datasetId', params: { datasetId }, search: { ...lang, from: mapId } }),
      });
      return;
    }
    clearPrivateLocks();
    const undoTo = state === 'public' ? 'private' : 'public';
    toast(state === 'public' ? t`“${title}” is now public.` : t`“${title}” is now private.`, {
      action: { label: t`Undo`, onClick: () => void changeVisibility(undoTo) },
    });
  };

  const handleDeleted = useCallback(() => {
    skipUnsavedChangesBlockerRef.current = true;
    navigate({ to: '/maps/editor', search: lang, replace: true });
  }, [lang, navigate]);

  const deleteMap = async () => {
    setIsDeleteConfirmOpen(false);
    setIsDeleting(true);
    try {
      await deleteMapMutation.mutateAsync({ mapId });
    } catch {
      setIsDeleting(false);
      toast.error(t`The map “${title}” wasn't deleted. Try again.`);
      return;
    }
    clearPrivateLocks();
    toast.success(t`The map “${title}” was deleted.`);
    handleDeleted();
  };

  /**
   * The copy carries the unsaved changes; only with some does the leave dialog ask about the original first. Its name
   * says it is a copy, „Buget 2025 (copie)” (owner, 10 Dec); an untitled map's copy stays untitled.
   */
  const makeCopy = () => {
    const copyName = typedTitle ? getAdvancedMapDatasetCopyTitle(typedTitle) : '';
    const cloneRef = createMapCloneHandoff({ mapState: { ...mapState, mapName: copyName }, mapDescription: mapDescriptionDraft });
    Analytics.capture(Analytics.EVENTS.AdvancedMapAnalyticsCloneHandoffUsed, { source: 'editor_menu' });
    void navigate({ to: '/maps/editor/new', search: { ...lang, cloneRef }, ignoreBlocker: !isDirtyRef.current });
  };

  const savedPublicId = mapQuery.data?.state === 'public' ? mapQuery.data.publicId?.trim() || null : null;
  const copyPublicLink = async () => {
    if (!savedPublicId) {
      return;
    }

    try {
      await navigator.clipboard.writeText(publicMapUrl(savedPublicId));
      toast.success(t`The public map link is copied`);
    } catch {
      toast.error(t`Failed to copy public map link`);
    }
  };

  const workspaceCapabilities = useMemo(() => ({ readOnly: false }), []);
  const openDetails = useCallback(() => setIsDetailsOpen(true), []);

  if (!isLoaded || (mapQuery.isLoading && isSignedIn)) {
    return (
      <div className="container mx-auto py-12">
        <LoadingSpinner text={t`Loading map editor...`} />
      </div>
    );
  }

  if (!isSignedIn) {
    return (
      <MapsSignInScene
        title={t`Sign in to open this map`}
        lede={t`Only its author can edit a map. If it is yours, sign in with the account you made it with.`}
      />
    );
  }

  // The API answers 404 alike for an unknown map and for another account's; a 403 is no more the reader's.
  if (forbiddenError || mapQuery.error?.status === 404) {
    return (
      <MapsMissingScene
        title={t`This map isn't among your maps`}
        lede={t`It may have been deleted, or the link is wrong or leads to someone else's map. Your maps are all in the list.`}
        list="maps"
      />
    );
  }

  if (mapQuery.error) {
    return <MapsFailedScene title={t`We couldn't load the map`} onRetry={() => void mapQuery.refetch()} />;
  }

  if (!mapQuery.data) {
    return null;
  }

  // Until the map's starting state is chosen (the server's, the tab's draft or a local version), nothing may edit it:
  // an edit now would be stamped as the newest draft and win over the saved map.
  if (!isInitialStateResolved) {
    return (
      <div className="container mx-auto py-12">
        <LoadingSpinner text={t`Loading map editor...`} />
      </div>
    );
  }

  const leaving = blocker.status === 'blocked';
  const saveState: SaveState | null = saveSnapshotMutation.isPending ? 'saving' : hasPendingChanges ? 'dirty' : null;

  return (
    <>
      <SeriesLeaveDialog
        open={leaving}
        title={title}
        changes={
          leaving
            ? countMapChanges(
                withMapTitle(mapQuery.data.lastSnapshot.config, mapQuery.data.title),
                mapQuery.data.description ?? '',
                mapState,
                mapDescriptionDraft
              )
            : 0
        }
        onStay={() => blocker.reset?.()}
        onDiscard={() => {
          forgetOnLeaveRef.current = { savedAt: mapQuery.data?.lastSnapshot.createdAt };
          blocker.proceed?.();
        }}
        onSaveAndLeave={() => {
          const { proceed, reset } = blocker;
          void saveMap().then((saved) => (saved ? proceed?.() : reset?.()));
        }}
      />

      <MapAnalyticsWorkspace
        // Moving to another map through history reuses this page; a fresh workspace drops a pending
        // confirmation or undo that belongs to the previous map.
        key={mapId}
        mode="owner"
        mapState={mapState}
        setMapState={setMapStateWithUndo}
        mapDescription={mapDescriptionDraft}
        capabilities={workspaceCapabilities}
        bundledGroupedSeriesData={mapQuery.data.groupedSeriesData}
        bundledRemoteBaseSeriesHash={bundledRemoteBaseSeriesHash}
        onApplyImportedConfig={handleApplyImportedConfig}
        mapZoomOverride={viewportRestore.mapZoom}
        mapCenterOverride={viewportRestore.mapCenter}
        onMapViewportChange={handleMapViewportChange}
        bar={
          <MapEditorBar
            typedTitle={typedTitle}
            visibility={mapQuery.data.state}
            saveState={saveState}
            saveDisabled={isRestoring}
            canUndo={history.canUndo}
            canRedo={history.canRedo}
            publicId={savedPublicId}
            onUndo={history.undo}
            onRedo={history.redo}
            onDetails={openDetails}
            onSave={requestSaveSnapshot}
            menu={{
              onVersions: () => setIsVersionsOpen(true),
              onCopyPublicLink: () => void copyPublicLink(),
              onCopy: makeCopy,
              onExport: () => void exportConfig(),
              onImport: (file) => void importConfigFile(file),
              onDelete: () => setIsDeleteConfirmOpen(true),
            }}
          />
        }
      />

      <MapDetailsSheet
        open={isDetailsOpen}
        title={isUntitledMap(mapState.mapName) ? '' : mapState.mapName}
        titleError={titleError && typedTitle === '' ? t`Write a title: it is how you find the map in the list.` : null}
        description={mapDescriptionDraft}
        visibility={mapQuery.data.state}
        visibilityBusy={updateMapMutation.isPending}
        publicUrl={savedPublicId ? publicMapUrl(savedPublicId) : null}
        publicNote={uploadedDatasetPublicBlockingMessage}
        onOpenChange={setIsDetailsOpen}
        onChange={changeDetails}
        onEditStart={() => {
          titleStepRef.current = false;
        }}
        onEditEnd={() => {
          titleStepRef.current = false;
        }}
        onVisibilityChange={(state) => void changeVisibility(state)}
        onCopyLink={() => void copyPublicLink()}
      />

      <MapEditorVersionsDialog
        open={isVersionsOpen}
        mapId={mapId}
        localSnapshots={localSnapshots}
        hasUnsavedChanges={hasPendingChanges}
        onRestoreSaved={restoreSavedVersion}
        onRestoreLocal={restoreLocalVersion}
        onClose={() => {
          abandonRestore();
          setIsVersionsOpen(false);
        }}
      />

      <ConfirmDeleteDialog
        open={isDeleteConfirmOpen}
        question={t`Delete the map?`}
        detail={
          savedPublicId
            ? t`“${title}” will no longer be at its public address. Your data series stay.`
            : t`“${title}” goes, with all its versions. Your data series stay.`
        }
        action={t`Delete the map`}
        onCancel={() => setIsDeleteConfirmOpen(false)}
        onConfirm={() => void deleteMap()}
      />
    </>
  );
}
