import { useEffect, useRef } from 'react';
import { toast } from 'sonner';
import { t } from '@lingui/core/macro';
import { isAfterResumeBarrier } from '@/features/maps-hub/utils/resume-barrier';
import { getLatestLocalDatasetSnapshot } from '@/features/advanced-map-datasets/local-snapshots/local-dataset-snapshots-db';
import { createComparableAdvancedMapDatasetDraftHash, hydrateAdvancedMapDatasetDraftWithReferenceRows } from '@/features/advanced-map-datasets/utils/draft';
import type { AdvancedMapDatasetDetail } from '@/features/advanced-map-datasets/api/schemas';
import {
  hasAdvancedMapDatasetPayloadDraftData,
  mapDatasetDetailToDraft,
  type AdvancedMapDatasetDraft,
  type AdvancedMapDatasetReferenceRow,
} from '@/features/advanced-map-datasets/types';

interface UseAdvancedMapDatasetEditorInitialStateInput {
  // Only an existing data series is resolved here; the page decides when a new one is ready.
  mode: 'new' | 'edit';
  resourceKey: string;
  datasetQueryData: AdvancedMapDatasetDetail | undefined;
  referenceRows: AdvancedMapDatasetReferenceRow[];
  isDatasetQueryFetching: boolean;
  draft: AdvancedMapDatasetDraft;
  draftUpdatedAt: string | null;
  isLoaded: boolean;
  isSignedIn: boolean;
  setDraft: (draft: AdvancedMapDatasetDraft) => void;
  setBaselineFromHash: (hash: string) => void;
  setIsInitialStateResolved: (value: boolean) => void;
}

function toTimestampMs(value: string | null | undefined): number {
  if (typeof value !== 'string') {
    return Number.NaN;
  }

  return new Date(value).getTime();
}

function readDraftRowValueText(row: AdvancedMapDatasetDraft['rows'][number]): string {
  if (typeof row.valueNumber === 'string') {
    return row.valueNumber;
  }

  if (typeof row.rawValue === 'string') {
    return row.rawValue;
  }

  if (typeof row.valueText === 'string') {
    return row.valueText;
  }

  if (typeof row.value === 'string') {
    return row.value;
  }

  if (typeof row.value === 'number' && Number.isFinite(row.value)) {
    return String(row.value);
  }

  return '';
}

function isBootstrapDraftShell(
  draft: AdvancedMapDatasetDraft,
  datasetQueryData: AdvancedMapDatasetDetail
): boolean {
  if (draft.datasetId === datasetQueryData.id) {
    return false;
  }

  if (datasetQueryData.publicId !== null && draft.publicId === datasetQueryData.publicId) {
    return false;
  }

  const hasMetadata =
    draft.title.trim() !== '' ||
    draft.description.trim() !== '' ||
    draft.markdown.trim() !== '' ||
    draft.unit.trim() !== '' ||
    draft.visibility !== 'private';
  const hasRowValues = draft.rows.some(
    (row) => readDraftRowValueText(row).trim() !== '' || row.valueJson !== null || hasAdvancedMapDatasetPayloadDraftData(row.payloadDraft)
  );

  return !hasMetadata && !hasRowValues;
}

export function useAdvancedMapDatasetEditorInitialState({
  mode,
  resourceKey,
  datasetQueryData,
  referenceRows,
  isDatasetQueryFetching,
  draft,
  draftUpdatedAt,
  isLoaded,
  isSignedIn,
  setDraft,
  setBaselineFromHash,
  setIsInitialStateResolved,
}: Readonly<UseAdvancedMapDatasetEditorInitialStateInput>): void {
  const hasResolvedInitialStateRef = useRef(false);

  useEffect(() => {
    if (mode !== 'edit') {
      return;
    }

    hasResolvedInitialStateRef.current = false;
    setIsInitialStateResolved(false);
  }, [mode, resourceKey, setIsInitialStateResolved]);

  useEffect(() => {
    if (
      mode !== 'edit' ||
      !datasetQueryData ||
      referenceRows.length === 0 ||
      isDatasetQueryFetching ||
      !isLoaded ||
      !isSignedIn ||
      hasResolvedInitialStateRef.current
    ) {
      return;
    }

    let isCancelled = false;

    const resolveInitialState = async () => {
      const serverUpdatedAtMs = toTimestampMs(datasetQueryData.updatedAt);
      const referenceRowsBySirutaCode = new Map(
        referenceRows.map((row) => [row.sirutaCode, row])
      );
      const serverDraft = mapDatasetDetailToDraft(
        resourceKey,
        datasetQueryData,
        referenceRowsBySirutaCode
      );
      setBaselineFromHash(createComparableAdvancedMapDatasetDraftHash(serverDraft));

      let resolvedDraft = draft;
      let newestDraftTimestampMs = Number.NaN;

      const draftBelongsToLoadedDataset =
        typeof draft.datasetId === 'string' &&
        draft.datasetId === datasetQueryData.id;
      const draftUpdatedAtMs = toTimestampMs(draftUpdatedAt);
      if (draftBelongsToLoadedDataset && Number.isFinite(draftUpdatedAtMs)) {
        newestDraftTimestampMs = draftUpdatedAtMs;
      } else {
        resolvedDraft = serverDraft;
      }

      try {
        const latestLocalSnapshot = await getLatestLocalDatasetSnapshot(resourceKey);
        // A version from before a leave without saving stays in Versiuni and is not resumed (the resume barrier).
        if (
          latestLocalSnapshot &&
          isAfterResumeBarrier(resourceKey, latestLocalSnapshot.updatedAt) &&
          !isBootstrapDraftShell(latestLocalSnapshot.draft, datasetQueryData)
        ) {
          const latestLocalSnapshotUpdatedAtMs = toTimestampMs(latestLocalSnapshot.updatedAt);
          const shouldUseLocalSnapshot =
            Number.isFinite(latestLocalSnapshotUpdatedAtMs) &&
            (!Number.isFinite(newestDraftTimestampMs) || latestLocalSnapshotUpdatedAtMs > newestDraftTimestampMs);

          if (shouldUseLocalSnapshot) {
            newestDraftTimestampMs = latestLocalSnapshotUpdatedAtMs;
            resolvedDraft = latestLocalSnapshot.draft;
          }
        }
      } catch {
        toast.error(t`Failed to load local snapshots`);
      }

      const shouldUseServerState =
        !Number.isFinite(newestDraftTimestampMs) ||
        (Number.isFinite(serverUpdatedAtMs) && newestDraftTimestampMs <= serverUpdatedAtMs);

      if (shouldUseServerState) {
        resolvedDraft = serverDraft;
      }

      if (isCancelled) {
        return;
      }

      // Storage omits blank rows, including every row when the last value was cleared.
      setDraft(hydrateAdvancedMapDatasetDraftWithReferenceRows(resolvedDraft, referenceRows));
      hasResolvedInitialStateRef.current = true;
      setIsInitialStateResolved(true);
    };

    void resolveInitialState();

    return () => {
      isCancelled = true;
    };
  }, [
    datasetQueryData,
    referenceRows,
    draft,
    draftUpdatedAt,
    isDatasetQueryFetching,
    isLoaded,
    isSignedIn,
    mode,
    resourceKey,
    setBaselineFromHash,
    setDraft,
    setIsInitialStateResolved,
  ]);
}
