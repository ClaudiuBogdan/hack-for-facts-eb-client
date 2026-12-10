import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createLazyFileRoute, useNavigate } from '@tanstack/react-router';
import { Plus } from 'lucide-react';
import { LoadingSpinner } from '@/components/ui/LoadingSpinner';
import { useAuth } from '@/lib/auth';
import { parseSearchParamJson } from '@/lib/router-search';
import { Analytics } from '@/lib/analytics';
import { t } from '@lingui/core/macro';
import {
  AdvancedMapAnalyticsUrlStateSchema,
  type AdvancedMapAnalyticsUrlState,
} from '@/schemas/advanced-map-analytics';
import { useMapEditorStorageFallbackWarning } from '@/features/advanced-map-analytics/hooks/use-map-editor-storage-fallback-warning';
import { useMapsLangSearch } from '@/features/maps-hub/navigation/maps-search';
import { mapCreateFailureDetail } from '@/features/maps-hub/data/failure-wording';
import { MapsSignInScene } from '@/features/advanced-map-analytics/components/maps-sign-in-scene';
import { MapsFailedScene } from '@/features/advanced-map-analytics/components/maps-state-scenes';
import { consumeMapCloneHandoff } from '@/features/advanced-map-analytics/store/map-clone-handoff';
import {
  useCreateAdvancedMapAnalyticsMapMutation,
  useSaveAdvancedMapAnalyticsSnapshotMutation,
} from '@/features/advanced-map-analytics/hooks/use-advanced-map-analytics';

export const Route = createLazyFileRoute('/maps/editor/new')({
  component: NewMapRouteComponent,
});

function createDefaultMapState(): AdvancedMapAnalyticsUrlState {
  return AdvancedMapAnalyticsUrlStateSchema.parse({});
}

function hasStateSearchParam(search: unknown): boolean {
  if (typeof search === 'object' && search !== null && Object.prototype.hasOwnProperty.call(search, 'state')) {
    return true;
  }

  if (typeof window === 'undefined') {
    return false;
  }

  return new URLSearchParams(window.location.search).has('state');
}

interface CloneStateResolutionMissing {
  status: 'missing';
}

interface CloneStateResolutionValid {
  status: 'valid';
  mapState: AdvancedMapAnalyticsUrlState;
  mapDescription: string;
  source: 'clone_ref' | 'legacy_state';
}

interface CloneStateResolutionInvalid {
  status: 'invalid';
}

type CloneStateResolution =
  | CloneStateResolutionMissing
  | CloneStateResolutionValid
  | CloneStateResolutionInvalid;

interface MapCreationAttempt {
  mapState: AdvancedMapAnalyticsUrlState;
  mapDescription: string;
  shouldSaveCloneSnapshot: boolean;
  existingMapId?: string;
}

export function NewMapRouteComponent() {
  const navigate = useNavigate({ from: '/maps/editor/new' });
  const search = Route.useSearch();
  const lang = useMapsLangSearch();
  const { isLoaded, isSignedIn } = useAuth();
  const createMapMutation = useCreateAdvancedMapAnalyticsMapMutation();
  const saveSnapshotMutation = useSaveAdvancedMapAnalyticsSnapshotMutation();
  // A failed attempt, with its reason in our words (none when we cannot tell): never the API's own message.
  const [failure, setFailure] = useState<{ readonly detail: string | null } | null>(null);
  const hasTriggeredCreationRef = useRef(false);
  const lastAttemptRef = useRef<MapCreationAttempt | null>(null);
  const cachedCloneResolutionByRef = useRef(new Map<string, CloneStateResolution>());

  useMapEditorStorageFallbackWarning();

  const cloneStateResolution = useMemo<CloneStateResolution>(() => {
    const cloneRef =
      typeof search === 'object' && search !== null && typeof (search as Record<string, unknown>).cloneRef === 'string'
        ? ((search as Record<string, unknown>).cloneRef as string).trim()
        : '';

    if (cloneRef.length > 0) {
      if (!isLoaded || !isSignedIn) return { status: 'missing' };
      const cachedResolution = cachedCloneResolutionByRef.current.get(cloneRef);
      if (cachedResolution) {
        return cachedResolution;
      }

      const cloneHandoff = consumeMapCloneHandoff(cloneRef);
      if (!cloneHandoff) {
        const invalidResolution: CloneStateResolution = { status: 'invalid' };
        cachedCloneResolutionByRef.current.set(cloneRef, invalidResolution);
        return invalidResolution;
      }

      Analytics.capture(Analytics.EVENTS.AdvancedMapAnalyticsCloneHandoffUsed, {
        source: 'new_route_clone_ref',
      });

      const validResolution: CloneStateResolution = {
        status: 'valid',
        mapState: cloneHandoff.mapState,
        mapDescription: cloneHandoff.mapDescription ?? '',
        source: 'clone_ref',
      };
      cachedCloneResolutionByRef.current.set(cloneRef, validResolution);
      return validResolution;
    }

    if (!hasStateSearchParam(search)) {
      return { status: 'missing' };
    }

    const searchState =
      typeof search === 'object' && search !== null && Object.prototype.hasOwnProperty.call(search, 'state')
        ? (search as Record<string, unknown>).state
        : undefined;
    const parsedSearchState = parseSearchParamJson(searchState);
    const parsedMapState = AdvancedMapAnalyticsUrlStateSchema.safeParse(parsedSearchState);

    if (!parsedMapState.success) {
      return { status: 'invalid' };
    }

    Analytics.capture(Analytics.EVENTS.AdvancedMapAnalyticsLegacyCloneStateUsed, {
      source: 'new_route_legacy_state',
    });

    return {
      status: 'valid',
      mapState: parsedMapState.data,
      mapDescription: '',
      source: 'legacy_state',
    };
  }, [isLoaded, isSignedIn, search]);

  const handleCreateMapFromState = useCallback(
    (attempt: MapCreationAttempt) => {
      if (hasTriggeredCreationRef.current) {
        return;
      }

      hasTriggeredCreationRef.current = true;
      lastAttemptRef.current = attempt;
      setFailure(null);

      const initialMapState = attempt.mapState;
      const title = initialMapState.mapName?.trim();
      const description = attempt.mapDescription.trim();

      void (async () => {
        let mapId = attempt.existingMapId;

        if (!mapId) {
          const createdMap = await createMapMutation.mutateAsync({
            mapState: initialMapState,
            title: title && title.length > 0 ? title : undefined,
            description: description.length > 0 ? description : undefined,
            state: 'private',
          });
          mapId = createdMap.id;
          lastAttemptRef.current = {
            ...attempt,
            existingMapId: mapId,
          };
        }

        if (attempt.shouldSaveCloneSnapshot) {
          await saveSnapshotMutation.mutateAsync({
            mapId,
            mapState: initialMapState,
            title: title && title.length > 0 ? title : undefined,
            stateAtSave: 'private',
            mapPatch: {
              description: description.length > 0 ? description : null,
            },
          });
        }

        navigate({
          to: '/maps/editor/$mapId',
          params: { mapId },
          search: (previousSearch) => {
            const nextSearch = { ...(previousSearch as Record<string, unknown>) };
            delete nextSearch.cloneRef;
            delete nextSearch.state;
            return { ...nextSearch, ...lang };
          },
          replace: true,
        });
      })().catch((error) => {
        setFailure({ detail: mapCreateFailureDetail(error) });
      });
    },
    [createMapMutation, lang, navigate, saveSnapshotMutation]
  );

  useEffect(() => {
    if (!isLoaded || !isSignedIn || hasTriggeredCreationRef.current) {
      return;
    }

    if (cloneStateResolution.status === 'invalid') {
      return;
    }

    if (cloneStateResolution.status === 'valid') {
      handleCreateMapFromState({
        mapState: cloneStateResolution.mapState,
        mapDescription: cloneStateResolution.mapDescription,
        shouldSaveCloneSnapshot: true,
      });
      return;
    }

    handleCreateMapFromState({
      mapState: createDefaultMapState(),
      mapDescription: '',
      shouldSaveCloneSnapshot: false,
    });
  }, [cloneStateResolution, handleCreateMapFromState, isLoaded, isSignedIn]);

  const handleRetryLastAttempt = () => {
    const attemptToRetry = lastAttemptRef.current;
    if (!attemptToRetry) {
      return;
    }

    hasTriggeredCreationRef.current = false;
    handleCreateMapFromState(attemptToRetry);
  };

  const handleCreateEmptyMap = () => {
    hasTriggeredCreationRef.current = false;
    handleCreateMapFromState({
      mapState: createDefaultMapState(),
      mapDescription: '',
      shouldSaveCloneSnapshot: false,
    });
  };

  if (!isLoaded) {
    return (
      <div className="container mx-auto py-12">
        <LoadingSpinner text={t`Preparing map creation...`} />
      </div>
    );
  }

  if (!isSignedIn) {
    return (
      <MapsSignInScene
        title={t`Sign in to make a map`}
        lede={t`The maps you make stay private until you choose to publish them.`}
      />
    );
  }

  if (cloneStateResolution.status === 'invalid' && !hasTriggeredCreationRef.current && !failure) {
    return (
      <MapsFailedScene
        title={t`This map link can't be read`}
        lede={t`It may have been cut short when it was copied. You can still start an empty map.`}
        onRetry={handleCreateEmptyMap}
        retry={{ label: t`Create empty map`, icon: <Plus aria-hidden="true" /> }}
      />
    );
  }

  if (failure) {
    // Why, by kind (`mapCreateFailureDetail`), under the actions; a failure we cannot name says nothing more.
    return <MapsFailedScene title={t`We couldn't create the map`} onRetry={handleRetryLastAttempt} detail={failure.detail} />;
  }

  return (
    <div className="container mx-auto py-12">
      <LoadingSpinner text={t`Creating map...`} />
    </div>
  );
}
