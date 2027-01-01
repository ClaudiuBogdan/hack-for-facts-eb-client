import { useEffect, useRef } from 'react';
import { toast } from 'sonner';
import { t } from '@lingui/core/macro';
import type { AdvancedMapAnalyticsMapDetail } from '@/features/advanced-map-analytics/api/schemas';
import { getLatestLocalMapSnapshot } from '@/features/advanced-map-analytics/local-snapshots/local-map-snapshots-db';
import { createComparableMapEditorHash } from '@/features/advanced-map-analytics/local-snapshots/map-editor-dirty-state';
import { isAfterResumeBarrier } from '@/features/maps-hub/utils/resume-barrier';
import { AdvancedMapAnalyticsUrlStateSchema, type AdvancedMapAnalyticsUrlState } from '@/schemas/advanced-map-analytics';
import { isUntitledMap } from '@/features/maps-hub/utils/maps-format';

interface UseMapEditorInitialStateInput {
  mapId: string;
  mapQueryData: AdvancedMapAnalyticsMapDetail | undefined;
  isMapQueryFetching: boolean;
  draftMapState: AdvancedMapAnalyticsUrlState;
  draftMapDescription: string;
  draftUpdatedAt: string | null;
  /** The map's title when the draft was opened (null in older drafts). */
  draftOpenedTitle: string | null;
  isLoaded: boolean;
  isSignedIn: boolean;
  setMapState: (
    updater:
      | AdvancedMapAnalyticsUrlState
      | ((prev: AdvancedMapAnalyticsUrlState) => AdvancedMapAnalyticsUrlState)
  ) => void;
  setBaselineFromHash: (hash: string) => void;
  setMapDescriptionDraft: (value: string) => void;
  setIsInitialStateResolved: (value: boolean) => void;
  /** Records the title the map opens under, for the next resume. */
  setDraftOpenedTitle: (title: string) => void;
}

const nameOf = (name: string) => (isUntitledMap(name) ? '' : name.trim());

/**
 * A state under the map's own title. The title is the server's truth: a rename in the hub changes it and not the
 * versions' `mapName`, so the editor opens, compares and saves the map under its title (a resumed state keeps a title
 * typed there, `resumeUnderTitle`). The server's „Untitled map” is no title.
 */
export function withMapTitle(state: AdvancedMapAnalyticsUrlState, title: string): AdvancedMapAnalyticsUrlState {
  return nameOf(state.mapName) === nameOf(title) ? state : { ...state, mapName: nameOf(title) };
}

/**
 * A resumed state's name: one typed there and not saved (it differs from the title the state was opened under) stays;
 * otherwise the map's title now, so a rename in the hub since still wins. A state with no opened title (older drafts
 * and versions) takes the map's title.
 */
function resumeUnderTitle(
  state: AdvancedMapAnalyticsUrlState,
  openedTitle: string | null | undefined,
  title: string
): AdvancedMapAnalyticsUrlState {
  const typed = typeof openedTitle === 'string' && nameOf(state.mapName) !== nameOf(openedTitle);
  return typed ? state : withMapTitle(state, title);
}

function toTimestampMs(value: string | null | undefined): number {
  if (typeof value !== 'string') {
    return Number.NaN;
  }

  return new Date(value).getTime();
}

export function useMapEditorInitialState({
  mapId,
  mapQueryData,
  isMapQueryFetching,
  draftMapState,
  draftMapDescription,
  draftUpdatedAt,
  draftOpenedTitle,
  isLoaded,
  isSignedIn,
  setMapState,
  setBaselineFromHash,
  setMapDescriptionDraft,
  setIsInitialStateResolved,
  setDraftOpenedTitle,
}: Readonly<UseMapEditorInitialStateInput>): void {
  const hasResolvedInitialStateRef = useRef(false);

  useEffect(() => {
    hasResolvedInitialStateRef.current = false;
    setIsInitialStateResolved(false);
  }, [mapId, setIsInitialStateResolved]);

  useEffect(() => {
    if (
      !mapQueryData ||
      isMapQueryFetching ||
      !isLoaded ||
      !isSignedIn ||
      hasResolvedInitialStateRef.current
    ) {
      return;
    }

    let isCancelled = false;

    const resolveInitialState = async () => {
      const serverSnapshotState = withMapTitle(mapQueryData.lastSnapshot.config, mapQueryData.title);
      const serverDescription = mapQueryData.description ?? '';
      const serverSnapshotCreatedAtMs = toTimestampMs(
        mapQueryData.lastSnapshot.createdAt
      );
      const serverBaselineHash = createComparableMapEditorHash(
        serverSnapshotState,
        serverDescription
      );
      setBaselineFromHash(serverBaselineHash);

      let resolvedMapState = serverSnapshotState;
      let resolvedDescription = serverDescription;
      let resolvedOpenedTitle: string | null | undefined = null;
      let newestDraftTimestampMs = Number.NaN;

      const draftUpdatedAtMs = toTimestampMs(draftUpdatedAt);
      if (Number.isFinite(draftUpdatedAtMs)) {
        newestDraftTimestampMs = draftUpdatedAtMs;
        resolvedMapState = draftMapState;
        resolvedDescription = draftMapDescription;
        resolvedOpenedTitle = draftOpenedTitle;
      }

      try {
        // Only the automatic versions resume work: the author's own (and the backups before an import or an export)
        // are restored from Versiuni. Nor those written before the resume barrier (a return to the saved map, a leave
        // without saving): they stay in Versiuni, and the saved map opens. Nor one that cannot be read.
        const latestLocalSnapshot = await getLatestLocalMapSnapshot(mapId, 'auto');
        const localMapState = AdvancedMapAnalyticsUrlStateSchema.safeParse(latestLocalSnapshot?.mapState);
        if (latestLocalSnapshot && localMapState.success && isAfterResumeBarrier(mapId, latestLocalSnapshot.updatedAt)) {
          const latestLocalSnapshotUpdatedAtMs = toTimestampMs(latestLocalSnapshot.updatedAt);
          const shouldUseLocalSnapshot =
            Number.isFinite(latestLocalSnapshotUpdatedAtMs) &&
            (!Number.isFinite(newestDraftTimestampMs) ||
              latestLocalSnapshotUpdatedAtMs > newestDraftTimestampMs);

          if (shouldUseLocalSnapshot) {
            newestDraftTimestampMs = latestLocalSnapshotUpdatedAtMs;
            resolvedMapState = localMapState.data;
            resolvedDescription = latestLocalSnapshot.mapDescription;
            resolvedOpenedTitle = latestLocalSnapshot.openedTitle;
          }
        }
      } catch {
        toast.error(t`Failed to load local snapshots`);
      }

      const shouldUseServerSnapshot =
        !Number.isFinite(newestDraftTimestampMs) ||
        (Number.isFinite(serverSnapshotCreatedAtMs) &&
          newestDraftTimestampMs <= serverSnapshotCreatedAtMs);

      if (shouldUseServerSnapshot) {
        resolvedMapState = serverSnapshotState;
        resolvedDescription = serverDescription;
        resolvedOpenedTitle = null;
      }

      if (isCancelled) {
        return;
      }

      setMapState(resumeUnderTitle(resolvedMapState, resolvedOpenedTitle, mapQueryData.title));
      if (isCancelled) {
        return;
      }
      setMapDescriptionDraft(resolvedDescription);
      setDraftOpenedTitle(nameOf(mapQueryData.title));
      hasResolvedInitialStateRef.current = true;
      setIsInitialStateResolved(true);
    };

    void resolveInitialState();

    return () => {
      isCancelled = true;
    };
  }, [
    draftMapDescription,
    draftMapState,
    draftOpenedTitle,
    draftUpdatedAt,
    isMapQueryFetching,
    isLoaded,
    isSignedIn,
    mapId,
    mapQueryData,
    setBaselineFromHash,
    setMapState,
    setMapDescriptionDraft,
    setIsInitialStateResolved,
    setDraftOpenedTitle,
  ]);
}
