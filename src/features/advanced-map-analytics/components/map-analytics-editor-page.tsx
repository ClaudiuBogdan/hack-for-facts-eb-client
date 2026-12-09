import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useBlocker, useNavigate } from '@tanstack/react-router';
import { toast } from 'sonner';
import { UnsavedChangesDialog } from '@/components/alerts/components/UnsavedChangesDialog';
import { LoadingSpinner } from '@/components/ui/LoadingSpinner';
import { useAuth } from '@/lib/auth';
import { type AdvancedMapAnalyticsUrlState } from '@/schemas/advanced-map-analytics';
import { MapAnalyticsWorkspace } from '@/features/advanced-map-analytics/components/map-analytics-workspace';
import { MapAnalyticsOwnerConfigModal } from '@/features/advanced-map-analytics/components/map-analytics-owner-config-modal';
import { MapAnalyticsAboutDialog } from '@/features/advanced-map-analytics/components/map-analytics-about-dialog';
import { MapAnalyticsSaveSnapshotDialog } from '@/features/advanced-map-analytics/components/map-analytics-save-snapshot-dialog';
import { MapAnalyticsLocalSnapshotsModal } from '@/features/advanced-map-analytics/components/map-analytics-local-snapshots-modal';
import { MapsSignInScene } from '@/features/advanced-map-analytics/components/maps-sign-in-scene';
import { MapsFailedScene, MapsMissingScene } from '@/features/advanced-map-analytics/components/maps-state-scenes';
import { MapEditorHeadRow, MapEditorSeriesLink } from '@/features/advanced-map-analytics/components/map-editor-head-row';
import { useMapsLangSearch } from '@/features/maps-hub/navigation/maps-search';
import {
  useAdvancedMapAnalyticsMapQuery,
  useSaveAdvancedMapAnalyticsSnapshotMutation,
} from '@/features/advanced-map-analytics/hooks/use-advanced-map-analytics';
import type { AdvancedMapAnalyticsApiError } from '@/features/advanced-map-analytics/api/advanced-map-analytics-api';
import { useMapLocalSnapshots } from '@/features/advanced-map-analytics/hooks/use-map-local-snapshots';
import { useMapEditorInitialState } from '@/features/advanced-map-analytics/hooks/use-map-editor-initial-state';
import { useMapEditorDraftStore } from '@/features/advanced-map-analytics/store/map-editor-draft-store';
import type { ImportedMapConfig } from '@/features/advanced-map-analytics/store/map-config-transfer';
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

export function MapAnalyticsEditorPage({ mapId, mapState, setMapState }: Readonly<MapAnalyticsEditorPageProps>) {
  const { isLoaded, isSignedIn, user } = useAuth();
  const snapshotKey = JSON.stringify([user?.id ?? null, mapId]);
  const navigate = useNavigate({ from: '/maps/editor/$mapId' });
  const lang = useMapsLangSearch();
  const [isOwnerConfigModalOpen, setIsOwnerConfigModalOpen] = useState(false);
  const [isAboutDialogOpen, setIsAboutDialogOpen] = useState(false);
  const [isSaveSnapshotDialogOpen, setIsSaveSnapshotDialogOpen] = useState(false);
  const [isLocalSnapshotsModalOpen, setIsLocalSnapshotsModalOpen] = useState(false);
  const [isInitialStateResolved, setIsInitialStateResolved] = useState(false);
  const skipUnsavedChangesBlockerRef = useRef(false);
  const mapDescriptionDraft = useMapEditorDraftStore(mapId, (state) => state.mapDescription);
  const draftUpdatedAt = useMapEditorDraftStore(mapId, (state) => state.updatedAt);
  const setMapDescriptionDraft = useMapEditorDraftStore(mapId, (state) => state.updateMapDescription);

  const mapQuery = useAdvancedMapAnalyticsMapQuery(mapId, isLoaded && isSignedIn);
  const saveSnapshotMutation = useSaveAdvancedMapAnalyticsSnapshotMutation();
  const {
    blockingMessage: uploadedDatasetPublicBlockingMessage,
  } = useUploadedMapDatasetPublicGuard(mapState.series, isLoaded && isSignedIn);
  const {
    snapshots: localSnapshots,
    isLoading: isLocalSnapshotsLoading,
    isDirty,
    createManualSnapshot,
    restoreSnapshot,
    deleteSnapshot,
    clearSnapshots,
    markCurrentAsSaved,
    setBaselineFromHash,
  } = useMapLocalSnapshots({
    mapId: snapshotKey,
    mapState,
    mapDescription: mapDescriptionDraft,
    currentVisibility: mapQuery.data?.state ?? 'private',
    enabled: isLoaded && isSignedIn && Boolean(mapQuery.data),
    isBaselineReady: isInitialStateResolved,
  });

  const blocker = useBlocker({
    shouldBlockFn: ({ current, next }) => {
      if (skipUnsavedChangesBlockerRef.current) {
        skipUnsavedChangesBlockerRef.current = false;
        return false;
      }

      return isDirty && next.pathname !== current.pathname;
    },
    withResolver: true,
    enableBeforeUnload: false,
  });

  useMapEditorInitialState({
    mapId: snapshotKey,
    mapQueryData: mapQuery.data,
    isMapQueryFetching: mapQuery.isFetching,
    draftMapState: mapState,
    draftMapDescription: mapDescriptionDraft,
    draftUpdatedAt,
    isLoaded,
    isSignedIn,
    setMapState,
    setBaselineFromHash,
    setMapDescriptionDraft,
    setIsInitialStateResolved,
  });

  useEffect(() => {
    setIsSaveSnapshotDialogOpen(false);
    setIsLocalSnapshotsModalOpen(false);
    setIsAboutDialogOpen(false);
  }, [mapId]);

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

  const handleConfirmSaveSnapshot = async (input: { description: string | null }) => {
    if (!mapQuery.data) {
      return;
    }

    const currentVisibility = mapQuery.data.state;
    if (currentVisibility === 'public' && uploadedDatasetPublicBlockingMessage) {
      toast.error(uploadedDatasetPublicBlockingMessage);
      return;
    }

    const mapTitle = mapState.mapName.trim();
    const trimmedMapDescription = mapDescriptionDraft.trim();

    try {
      await saveSnapshotMutation.mutateAsync({
        mapId,
        mapState,
        title: mapTitle.length > 0 ? mapTitle : mapQuery.data.title,
        description: input.description,
        mapPatch: {
          description: trimmedMapDescription.length > 0 ? trimmedMapDescription : null,
        },
      });
      try {
        await createManualSnapshot({
          description: input.description,
          stateAtSave: currentVisibility,
        });
      } catch {
        // Local snapshot failure is non-fatal — server save already succeeded
      }
      markCurrentAsSaved();
      setIsSaveSnapshotDialogOpen(false);
      toast.success(t`Snapshot saved`);
    } catch (error) {
      const message = error instanceof Error ? error.message : t`Failed to save snapshot`;
      toast.error(message);
    }
  };

  const handleRestoreLocalSnapshot = async (snapshotId: number) => {
    const snapshot = await restoreSnapshot(snapshotId);
    if (!snapshot) {
      return;
    }

    setMapState(snapshot.mapState);
    setMapDescriptionDraft(snapshot.mapDescription);
    setIsLocalSnapshotsModalOpen(false);
    toast.success(t`Local snapshot restored`);
  };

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

    setMapState(nextConfig.mapState);
    setMapDescriptionDraft(nextConfig.mapDescription);
    toast.success(t`Map configuration imported`);
  }, [createManualSnapshot, mapQuery.data, setMapDescriptionDraft, setMapState]);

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

  const workspaceCapabilities = useMemo(() => ({ readOnly: false }), []);
  const openOwnerConfig = useCallback(() => setIsOwnerConfigModalOpen(true), []);
  const openAboutDialog = useCallback(() => setIsAboutDialogOpen(true), []);
  const requestSaveSnapshot = useCallback(() => setIsSaveSnapshotDialogOpen(true), []);
  const openLocalSnapshots = useCallback(() => setIsLocalSnapshotsModalOpen(true), []);
  const handleMapNameChange = useCallback((nextMapName: string) => {
    setMapState((previousState) => ({
      ...previousState,
      mapName: nextMapName,
    }));
  }, [setMapState]);
  const handleSaveAbout = useCallback(({ title, description }: { title: string; description: string }) => {
    // Only what changed: a description write stamps the draft as edited.
    if (title !== mapState.mapName) {
      handleMapNameChange(title);
    }
    if (description !== mapDescriptionDraft) {
      setMapDescriptionDraft(description);
    }
    setIsAboutDialogOpen(false);
  }, [handleMapNameChange, mapDescriptionDraft, mapState.mapName, setMapDescriptionDraft]);
  const handleCountyBoundariesEnabledChange = useCallback((enabled: boolean) => {
    setMapState((previousState) => ({
      ...previousState,
      mapLayers: {
        ...previousState.mapLayers,
        countyBoundaries: enabled,
      },
    }));
  }, [setMapState]);
  const handleLoadSnapshot = useCallback((nextMapState: AdvancedMapAnalyticsUrlState, nextMapDescription: string) => {
    setMapState(nextMapState);
    setMapDescriptionDraft(nextMapDescription);
  }, [setMapDescriptionDraft, setMapState]);
  const handleDeleted = useCallback(() => {
    skipUnsavedChangesBlockerRef.current = true;
    navigate({ to: '/maps/editor', search: lang, replace: true });
  }, [lang, navigate]);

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

  return (
    <>
      <UnsavedChangesDialog
        open={blocker.status === 'blocked' && isDirty}
        onStay={() => blocker.reset?.()}
        onLeave={() => blocker.proceed?.()}
        isSaving={saveSnapshotMutation.isPending}
      />

      <MapAnalyticsWorkspace
        // Moving to another map through history reuses this page; a fresh workspace drops a pending
        // confirmation or undo that belongs to the previous map.
        key={mapId}
        mode="owner"
        mapState={mapState}
        setMapState={setMapState}
        mapDescription={mapDescriptionDraft}
        capabilities={workspaceCapabilities}
        onOpenOwnerConfig={openOwnerConfig}
        onOpenAboutDialog={openAboutDialog}
        hasPendingChanges={isInitialStateResolved && isDirty}
        onRequestSaveSnapshot={requestSaveSnapshot}
        onOpenLocalSnapshots={openLocalSnapshots}
        isSavingSnapshot={saveSnapshotMutation.isPending}
        localSnapshotCount={localSnapshots.length}
        bundledGroupedSeriesData={mapQuery.data.groupedSeriesData}
        bundledRemoteBaseSeriesHash={bundledRemoteBaseSeriesHash}
        onApplyImportedConfig={handleApplyImportedConfig}
        onBeforeExportConfig={handleBeforeExportConfig}
        mapZoomOverride={viewportRestore.mapZoom}
        mapCenterOverride={viewportRestore.mapCenter}
        onMapViewportChange={handleMapViewportChange}
        panelHead={
          <MapEditorHeadRow visibility={mapQuery.data.state} publicId={mapQuery.data.publicId} title={mapQuery.data.title} />
        }
        seriesFooter={<MapEditorSeriesLink mapId={mapId} />}
      />

      <MapAnalyticsOwnerConfigModal
        open={isOwnerConfigModalOpen}
        mapId={mapId}
        currentMapState={mapState}
        currentVisibility={mapQuery.data.state}
        currentPublicId={mapQuery.data.publicId}
        publicVisibilityErrorMessage={uploadedDatasetPublicBlockingMessage}
        mapDescription={mapDescriptionDraft}
        onOpenChange={setIsOwnerConfigModalOpen}
        onCountyBoundariesEnabledChange={handleCountyBoundariesEnabledChange}
        onRequestSaveSnapshot={requestSaveSnapshot}
        onBeforeExportConfig={handleBeforeExportConfig}
        onLoadSnapshot={handleLoadSnapshot}
        onApplyImportedConfig={handleApplyImportedConfig}
        onDeleted={handleDeleted}
      />

      <MapAnalyticsAboutDialog
        open={isAboutDialogOpen}
        title={mapState.mapName}
        description={mapDescriptionDraft}
        onOpenChange={setIsAboutDialogOpen}
        onSave={handleSaveAbout}
      />

      <MapAnalyticsSaveSnapshotDialog
        open={isSaveSnapshotDialogOpen}
        defaultVisibility={mapQuery.data.state}
        isPending={saveSnapshotMutation.isPending}
        publicVisibilityErrorMessage={uploadedDatasetPublicBlockingMessage}
        onOpenChange={setIsSaveSnapshotDialogOpen}
        onConfirm={handleConfirmSaveSnapshot}
      />

      <MapAnalyticsLocalSnapshotsModal
        open={isLocalSnapshotsModalOpen}
        snapshots={localSnapshots}
        isLoading={isLocalSnapshotsLoading}
        isBusy={saveSnapshotMutation.isPending}
        onOpenChange={setIsLocalSnapshotsModalOpen}
        onLoad={handleRestoreLocalSnapshot}
        onDelete={deleteSnapshot}
        onClearAll={clearSnapshots}
      />
    </>
  );
}
