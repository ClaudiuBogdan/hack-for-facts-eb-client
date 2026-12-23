import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { t } from '@lingui/core/macro';
import { useAutosaveWriter } from '@/features/maps-hub/hooks/use-autosave-writer';
import { isAfterResumeBarrier } from '@/features/maps-hub/utils/resume-barrier';
import {
  clearLocalDatasetSnapshots,
  createLocalDatasetSnapshot,
  deleteLocalDatasetSnapshot,
  getLocalDatasetSnapshot,
  listLocalDatasetSnapshots,
  updateLocalDatasetSnapshot,
  type LocalDatasetSnapshotRecord,
} from '@/features/advanced-map-datasets/local-snapshots/local-dataset-snapshots-db';
import { createComparableAdvancedMapDatasetDraftHash } from '@/features/advanced-map-datasets/utils/draft';
import { getDatasetEditorDraft, readNewDraftResourceKey } from '@/features/advanced-map-datasets/store/dataset-editor-draft-store';
import { useDebouncedCallback } from '@/lib/hooks/useDebouncedCallback';
import {
  createEmptyAdvancedMapDatasetDraft,
  toSerializableAdvancedMapDatasetDraft,
  type AdvancedMapDatasetDraft,
} from '@/features/advanced-map-datasets/types';

const LOCAL_AUTOSAVE_DEBOUNCE_MS = 2_000;
const AUTO_SNAPSHOT_COALESCE_WINDOW_MS = 5 * 60_000;
const EMPTY_DRAFT_HASH = createComparableAdvancedMapDatasetDraftHash(createEmptyAdvancedMapDatasetDraft(''));

/**
 * What the draft is compared with to tell whether it is unsaved. A new series has nothing saved: an empty draft, so one
 * restored with content reads as unsaved (R13-C4 a). A saved series starts from what it opened with (the editor then
 * sets the server's version once it has it).
 */
function baselineHashFor(resourceKey: string, comparableHash: string): string {
  return readNewDraftResourceKey(resourceKey) !== null ? EMPTY_DRAFT_HASH : comparableHash;
}

interface UseAdvancedMapDatasetLocalSnapshotsParams {
  resourceKey: string;
  draft: AdvancedMapDatasetDraft;
  enabled?: boolean;
  isBaselineReady?: boolean;
}

interface CreateManualSnapshotInput {
  description: string | null;
}

export function useAdvancedMapDatasetLocalSnapshots({
  resourceKey,
  draft,
  enabled = true,
  isBaselineReady = true,
}: Readonly<UseAdvancedMapDatasetLocalSnapshotsParams>) {
  const [snapshots, setSnapshots] = useState<LocalDatasetSnapshotRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [lastAutosavedAt, setLastAutosavedAt] = useState<string | null>(null);
  // Every edit: hash the draft as it is; it is serialised only when a version is written.
  const comparableHash = useMemo(() => createComparableAdvancedMapDatasetDraftHash(draft), [draft]);
  const [baselineComparableHash, setBaselineState] = useState(() => baselineHashFor(resourceKey, comparableHash));
  const isDirty = isBaselineReady && baselineComparableHash !== comparableHash;
  // The baseline and readiness as of now, for `isDirtyNow` (a leave or an unload, between renders).
  const baselineRef = useRef(baselineComparableHash);
  const isBaselineReadyRef = useRef(isBaselineReady);
  isBaselineReadyRef.current = isBaselineReady;
  const setBaselineComparableHash = useCallback((hash: string) => {
    baselineRef.current = hash;
    setBaselineState(hash);
  }, []);
  const comparableHashRef = useRef(comparableHash);
  const writerRef = useAutosaveWriter(resourceKey, enabled && isDirty ? comparableHash : undefined);
  comparableHashRef.current = comparableHash;

  useEffect(() => {
    setBaselineComparableHash(baselineHashFor(resourceKey, comparableHashRef.current));
    setLastAutosavedAt(null);
  }, [resourceKey, setBaselineComparableHash]);

  const refreshSnapshots = useCallback(async () => {
    if (!enabled || resourceKey.trim() === '') {
      setSnapshots([]);
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    try {
      setSnapshots(await listLocalDatasetSnapshots(resourceKey));
    } catch {
      setSnapshots([]);
      toast.error(t`Failed to load local snapshots`);
    } finally {
      setIsLoading(false);
    }
  }, [enabled, resourceKey]);

  useEffect(() => {
    void refreshSnapshots();
  }, [refreshSnapshots]);

  const writeAutosaveSnapshot = useCallback(async () => {
    const writer = writerRef.current;
    if (!writer || writer.dirtyHash !== comparableHash || resourceKey.trim() === '' || writer.pendingHash === comparableHash) {
      return;
    }

    writer.pendingHash = comparableHash;
    const nowTimestampMs = Date.now();
    const autosave = {
      timestamp: new Date(nowTimestampMs).toISOString(),
      isCurrent: () => writerRef.current === writer && writer.dirtyHash === comparableHash,
    };

    try {
      const latestSnapshots = await listLocalDatasetSnapshots(resourceKey);
      const latestSnapshot = latestSnapshots[0];

      if (!autosave.isCurrent() || latestSnapshot?.comparableHash === comparableHash) {
        return;
      }

      const latestSnapshotUpdatedAtMs = latestSnapshot ? new Date(latestSnapshot.updatedAt).getTime() : 0;
      // Never into a version from before the resume barrier (a leave without saving): that one is kept as it is.
      const canCoalesceAutoSnapshot =
        latestSnapshot?.source === 'auto' &&
        latestSnapshot.id === writer.lastAutoId &&
        isAfterResumeBarrier(resourceKey, latestSnapshot.updatedAt) &&
        nowTimestampMs - latestSnapshotUpdatedAtMs <= AUTO_SNAPSHOT_COALESCE_WINDOW_MS &&
        typeof latestSnapshot.id === 'number';

      const input = {
        description: null,
        draft: toSerializableAdvancedMapDatasetDraft(draft),
        comparableHash,
      };
      const snapshot = canCoalesceAutoSnapshot && latestSnapshot.id !== undefined
        ? await updateLocalDatasetSnapshot(latestSnapshot.id, input, autosave)
        : await createLocalDatasetSnapshot({ resourceKey, source: 'auto', ...input }, autosave);
      if (!snapshot) {
        if (!autosave.isCurrent()) return;
        throw new Error('Local snapshots are unavailable');
      }
      writer.lastAutoId = snapshot.id;
      if (writerRef.current !== writer) return;
      setLastAutosavedAt(autosave.timestamp);
      const nextSnapshots = await listLocalDatasetSnapshots(resourceKey);
      if (writerRef.current === writer) setSnapshots(nextSnapshots);
    } catch {
      toast.error(t`Failed to autosave local snapshot`);
    } finally {
      if (writer.pendingHash === comparableHash) writer.pendingHash = undefined;
    }
  }, [comparableHash, draft, resourceKey, writerRef]);

  const debouncedAutosave = useDebouncedCallback(() => {
    void writeAutosaveSnapshot();
  }, LOCAL_AUTOSAVE_DEBOUNCE_MS);

  useEffect(() => {
    if (!enabled || !isBaselineReady || resourceKey.trim() === '') {
      return;
    }

    debouncedAutosave();
  }, [comparableHash, debouncedAutosave, enabled, isBaselineReady, resourceKey]);

  const createManualSnapshot = useCallback(
    async (input: CreateManualSnapshotInput): Promise<boolean> => {
      if (!enabled || resourceKey.trim() === '') {
        return false;
      }

      try {
        const createdSnapshot = await createLocalDatasetSnapshot({
          resourceKey,
          source: 'manual',
          description: input.description,
          draft: toSerializableAdvancedMapDatasetDraft(draft),
          comparableHash,
        });
        if (createdSnapshot === null) {
          throw new Error('Local snapshots are unavailable');
        }
        await refreshSnapshots();
        return true;
      } catch {
        toast.error(t`Failed to save local snapshot`);
        return false;
      }
    },
    [comparableHash, draft, enabled, refreshSnapshots, resourceKey]
  );

  const restoreSnapshot = useCallback(
    async (snapshotId: number): Promise<LocalDatasetSnapshotRecord | null> => {
      if (!enabled || resourceKey.trim() === '') {
        return null;
      }

      try {
        const snapshot = await getLocalDatasetSnapshot(snapshotId);
        if (!snapshot || snapshot.resourceKey !== resourceKey) {
          return null;
        }

        return snapshot;
      } catch {
        toast.error(t`Failed to restore local snapshot`);
        return null;
      }
    },
    [enabled, resourceKey]
  );

  const deleteSnapshot = useCallback(
    async (snapshotId: number) => {
      try {
        await deleteLocalDatasetSnapshot(snapshotId);
        await refreshSnapshots();
      } catch {
        toast.error(t`Failed to delete local snapshot`);
      }
    },
    [refreshSnapshots]
  );

  const clearSnapshots = useCallback(async () => {
    if (resourceKey.trim() === '') {
      return;
    }

    try {
      await clearLocalDatasetSnapshots(resourceKey);
      await refreshSnapshots();
    } catch {
      toast.error(t`Failed to clear local snapshots`);
    }
  }, [refreshSnapshots, resourceKey]);

  const markCurrentAsSaved = useCallback(() => {
    setBaselineComparableHash(comparableHash);
  }, [comparableHash, setBaselineComparableHash]);

  const setBaselineFromHash = setBaselineComparableHash;

  /** Whether the draft in the store differs from the baseline right now (`isDirty` is as of the last render). */
  const isDirtyNow = useCallback(
    () => isBaselineReadyRef.current && baselineRef.current !== createComparableAdvancedMapDatasetDraftHash(getDatasetEditorDraft(resourceKey)),
    [resourceKey]
  );

  return {
    snapshots,
    isLoading,
    isDirty,
    isDirtyNow,
    lastAutosavedAt,
    createManualSnapshot,
    restoreSnapshot,
    deleteSnapshot,
    clearSnapshots,
    markCurrentAsSaved,
    setBaselineFromHash,
  };
}
