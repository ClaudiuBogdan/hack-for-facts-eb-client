import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { t } from '@lingui/core/macro';
import type { AdvancedMapAnalyticsVisibility } from '@/features/advanced-map-analytics/api/schemas';
import {
  clearLocalMapSnapshots,
  createLocalMapSnapshot,
  deleteLocalMapSnapshot,
  getLocalMapSnapshot,
  listLocalMapSnapshots,
  updateLocalMapSnapshot,
  type LocalMapSnapshotRecord,
} from '@/features/advanced-map-analytics/local-snapshots/local-map-snapshots-db';
import { createComparableMapEditorHash } from '@/features/advanced-map-analytics/local-snapshots/map-editor-dirty-state';
import { useAutosaveWriter } from '@/features/maps-hub/hooks/use-autosave-writer';
import { isAfterResumeBarrier } from '@/features/maps-hub/utils/resume-barrier';
import { useDebouncedCallback } from '@/lib/hooks/useDebouncedCallback';
import type { AdvancedMapAnalyticsUrlState } from '@/schemas/advanced-map-analytics';

const LOCAL_AUTOSAVE_DEBOUNCE_MS = 2_000;
const AUTO_SNAPSHOT_COALESCE_WINDOW_MS = 5 * 60_000;

interface UseMapLocalSnapshotsParams {
  mapId: string;
  mapState: AdvancedMapAnalyticsUrlState;
  mapDescription: string;
  currentVisibility: AdvancedMapAnalyticsVisibility;
  /** The map's title when the editor opened it, kept with each automatic version (a differing name was typed). */
  openedTitle?: string | null;
  enabled?: boolean;
  isBaselineReady?: boolean;
}

interface CreateManualSnapshotInput {
  description: string | null;
  stateAtSave: AdvancedMapAnalyticsVisibility;
}

interface UseMapLocalSnapshotsResult {
  snapshots: LocalMapSnapshotRecord[];
  isLoading: boolean;
  isDirty: boolean;
  lastAutosavedAt: string | null;
  requestAutosave: () => void;
  createManualSnapshot: (input: CreateManualSnapshotInput) => Promise<void>;
  restoreSnapshot: (snapshotId: number) => Promise<LocalMapSnapshotRecord | null>;
  deleteSnapshot: (snapshotId: number) => Promise<void>;
  clearSnapshots: () => Promise<void>;
  markCurrentAsSaved: () => void;
  setBaselineFromHash: (hash: string) => void;
  /** Reads this browser's versions again (after some were deleted elsewhere). */
  refreshSnapshots: () => Promise<void>;
}

export function useMapLocalSnapshots({
  mapId,
  mapState,
  mapDescription,
  currentVisibility,
  openedTitle = null,
  enabled = true,
  isBaselineReady = true,
}: Readonly<UseMapLocalSnapshotsParams>): UseMapLocalSnapshotsResult {
  const [snapshots, setSnapshots] = useState<LocalMapSnapshotRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [lastAutosavedAt, setLastAutosavedAt] = useState<string | null>(null);
  const comparableHash = useMemo(
    () => createComparableMapEditorHash(mapState, mapDescription),
    [mapDescription, mapState]
  );
  const [baselineComparableHash, setBaselineComparableHash] = useState(comparableHash);
  const isDirty = isBaselineReady && baselineComparableHash !== comparableHash;
  const comparableHashRef = useRef(comparableHash);
  const writerRef = useAutosaveWriter(mapId, enabled && isDirty ? comparableHash : undefined);
  comparableHashRef.current = comparableHash;

  useEffect(() => {
    setBaselineComparableHash(comparableHashRef.current);
    setLastAutosavedAt(null);
  }, [mapId]);

  const refreshSnapshots = useCallback(async () => {
    if (!enabled || mapId.trim().length === 0) {
      setSnapshots([]);
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    try {
      const nextSnapshots = await listLocalMapSnapshots(mapId);
      setSnapshots(nextSnapshots);
    } catch {
      setSnapshots([]);
      toast.error(t`Failed to load local snapshots`);
    } finally {
      setIsLoading(false);
    }
  }, [enabled, mapId]);

  useEffect(() => {
    void refreshSnapshots();
  }, [refreshSnapshots]);

  const writeAutosaveSnapshot = useCallback(async () => {
    const writer = writerRef.current;
    if (!writer || writer.dirtyHash !== comparableHash || mapId.trim() === '' || writer.pendingHash === comparableHash) {
      return;
    }

    writer.pendingHash = comparableHash;
    const nowTimestampMs = Date.now();
    const autosave = {
      timestamp: new Date(nowTimestampMs).toISOString(),
      isCurrent: () => writerRef.current === writer && writer.dirtyHash === comparableHash,
    };

    try {
      const latestSnapshots = await listLocalMapSnapshots(mapId);
      const latestSnapshot = latestSnapshots[0];

      if (!autosave.isCurrent() || latestSnapshot?.comparableHash === comparableHash) {
        return;
      }

      const latestSnapshotUpdatedAtMs =
        latestSnapshot ? new Date(latestSnapshot.updatedAt).getTime() : 0;
      // Never into an automatic version from before the resume barrier: that one is kept as it is.
      const canCoalesceAutoSnapshot =
        latestSnapshot?.source === 'auto' &&
        latestSnapshot.id === writer.lastAutoId &&
        isAfterResumeBarrier(mapId, latestSnapshot.updatedAt) &&
        nowTimestampMs - latestSnapshotUpdatedAtMs <= AUTO_SNAPSHOT_COALESCE_WINDOW_MS &&
        typeof latestSnapshot.id === 'number';

      const input = {
        description: null,
        stateAtSave: currentVisibility,
        mapState,
        mapDescription,
        comparableHash,
        ...(openedTitle === null ? {} : { openedTitle }),
      };
      const snapshot = canCoalesceAutoSnapshot && latestSnapshot.id !== undefined
        ? await updateLocalMapSnapshot(latestSnapshot.id, input, autosave)
        : await createLocalMapSnapshot({ mapId, source: 'auto', ...input }, autosave);
      if (!snapshot) return;
      writer.lastAutoId = snapshot.id;
      if (writerRef.current !== writer) return;
      setLastAutosavedAt(autosave.timestamp);
      const nextSnapshots = await listLocalMapSnapshots(mapId);
      if (writerRef.current === writer) setSnapshots(nextSnapshots);
    } catch {
      toast.error(t`Failed to autosave local snapshot`);
    } finally {
      if (writer.pendingHash === comparableHash) writer.pendingHash = undefined;
    }
  }, [
    comparableHash,
    currentVisibility,
    writerRef,
    mapDescription,
    mapId,
    mapState,
    openedTitle,
  ]);

  const debouncedAutosave = useDebouncedCallback(() => {
    void writeAutosaveSnapshot();
  }, LOCAL_AUTOSAVE_DEBOUNCE_MS);

  const requestAutosave = useCallback(() => {
    if (!isBaselineReady) {
      return;
    }

    debouncedAutosave();
  }, [debouncedAutosave, isBaselineReady]);

  useEffect(() => {
    if (!enabled || !isBaselineReady || mapId.trim().length === 0) {
      return;
    }

    requestAutosave();
  }, [comparableHash, enabled, isBaselineReady, mapDescription, mapId, requestAutosave]);

  const createManualSnapshot = useCallback(
    async (input: CreateManualSnapshotInput) => {
      if (!enabled || mapId.trim().length === 0) {
        return;
      }

      try {
        await createLocalMapSnapshot({
          mapId,
          source: 'manual',
          description: input.description,
          stateAtSave: input.stateAtSave,
          mapState,
          mapDescription,
          comparableHash,
        });
        await refreshSnapshots();
      } catch {
        toast.error(t`Failed to save local snapshot`);
      }
    },
    [comparableHash, enabled, mapDescription, mapId, mapState, refreshSnapshots]
  );

  const restoreSnapshot = useCallback(
    async (snapshotId: number): Promise<LocalMapSnapshotRecord | null> => {
      if (!enabled || mapId.trim().length === 0) {
        return null;
      }

      try {
        const snapshot = await getLocalMapSnapshot(snapshotId);
        if (!snapshot || snapshot.mapId !== mapId) {
          // Deleted since the list was read (a return to the saved map clears the automatic ones): said, and the list
          // read again.
          toast.error(t`This version is no longer in this browser.`);
          void refreshSnapshots();
          return null;
        }

        return snapshot;
      } catch {
        toast.error(t`Failed to restore local snapshot`);
        return null;
      }
    },
    [enabled, mapId, refreshSnapshots]
  );

  const removeSnapshot = useCallback(
    async (snapshotId: number) => {
      try {
        await deleteLocalMapSnapshot(snapshotId);
        await refreshSnapshots();
      } catch {
        toast.error(t`Failed to delete local snapshot`);
      }
    },
    [refreshSnapshots]
  );

  const clearSnapshots = useCallback(async () => {
    if (mapId.trim().length === 0) {
      return;
    }

    try {
      await clearLocalMapSnapshots(mapId);
      await refreshSnapshots();
    } catch {
      toast.error(t`Failed to clear local snapshots`);
    }
  }, [mapId, refreshSnapshots]);

  const markCurrentAsSaved = useCallback(() => {
    setBaselineComparableHash(comparableHash);
  }, [comparableHash]);

  const setBaselineFromHash = useCallback((hash: string) => {
    setBaselineComparableHash(hash);
  }, []);

  return {
    snapshots,
    isLoading,
    isDirty,
    lastAutosavedAt,
    requestAutosave,
    createManualSnapshot,
    restoreSnapshot,
    deleteSnapshot: removeSnapshot,
    clearSnapshots,
    markCurrentAsSaved,
    setBaselineFromHash,
    refreshSnapshots,
  };
}
