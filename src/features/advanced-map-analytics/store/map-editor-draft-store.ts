import { useOptionalUser } from '@/lib/auth';
import { useSyncExternalStore } from 'react';
import { createStore, type StoreApi } from 'zustand/vanilla';
import { createJSONStorage, persist } from 'zustand/middleware';
import {
  AdvancedMapAnalyticsUrlStateSchema,
  type AdvancedMapAnalyticsUrlState,
} from '@/schemas/advanced-map-analytics';
import {
  createSafeSessionStateStorage,
  removeSafeSessionStorageItem,
} from '@/features/advanced-map-analytics/storage/safe-session-storage';

interface MapEditorDraftSnapshot {
  mapState: AdvancedMapAnalyticsUrlState;
  mapDescription: string;
  updatedAt: string | null;
  /** The map's title when the editor opened it: a name that differs from it was typed (null in older drafts). */
  openedTitle: string | null;
}

interface MapEditorDraftStoreState extends MapEditorDraftSnapshot {
  replaceDraft: (nextDraft: {
    mapState: AdvancedMapAnalyticsUrlState;
    mapDescription: string;
    updatedAt?: string;
  }) => void;
  updateMapState: (
    updater:
      | AdvancedMapAnalyticsUrlState
      | ((previousState: AdvancedMapAnalyticsUrlState) => AdvancedMapAnalyticsUrlState)
  ) => void;
  updateMapDescription: (nextMapDescription: string) => void;
  setOpenedTitle: (title: string) => void;
  clearDraft: () => void;
}

type MapEditorDraftStoreApi = StoreApi<MapEditorDraftStoreState>;

const mapEditorDraftStoreByMapId = new Map<string, MapEditorDraftStoreApi>();

function getMapEditorDraftStorageKey(mapId: string): string {
  return `ama-editor-draft:${mapId.trim()}`;
}

function createInitialDraftState(): MapEditorDraftSnapshot {
  return {
    mapState: AdvancedMapAnalyticsUrlStateSchema.parse({}),
    mapDescription: '',
    updatedAt: null,
    openedTitle: null,
  };
}

function normalizePersistedDraft(
  persistedDraft: unknown,
  currentDraft: MapEditorDraftStoreState
): Pick<MapEditorDraftStoreState, 'mapState' | 'mapDescription' | 'updatedAt' | 'openedTitle'> {
  const persistedRecord = (persistedDraft ?? {}) as Partial<MapEditorDraftSnapshot>;
  const parsedMapState = AdvancedMapAnalyticsUrlStateSchema.safeParse(persistedRecord.mapState);

  // A draft that cannot be read is no draft: an empty one under its time would open over the saved map.
  if (!parsedMapState.success) {
    return {
      mapState: currentDraft.mapState,
      mapDescription: currentDraft.mapDescription,
      updatedAt: currentDraft.updatedAt,
      openedTitle: currentDraft.openedTitle,
    };
  }

  return {
    mapState: parsedMapState.data,
    mapDescription:
      typeof persistedRecord.mapDescription === 'string'
        ? persistedRecord.mapDescription
        : currentDraft.mapDescription,
    updatedAt:
      typeof persistedRecord.updatedAt === 'string' ? persistedRecord.updatedAt : currentDraft.updatedAt,
    openedTitle:
      typeof persistedRecord.openedTitle === 'string' ? persistedRecord.openedTitle : currentDraft.openedTitle,
  };
}

/**
 * The checked next state, with every list or object the change left alone the same as before: the check copies them,
 * and a map reads a new one as new data (a letter typed in the title would compute the whole map again). Plain values
 * are the check's: it may have read them from an older version's names.
 */
function keepUnchangedParts(
  previous: AdvancedMapAnalyticsUrlState,
  next: AdvancedMapAnalyticsUrlState,
  checked: AdvancedMapAnalyticsUrlState
): AdvancedMapAnalyticsUrlState {
  const unchanged = Object.entries(previous).filter(
    ([key, value]) => typeof value === 'object' && value !== null && next[key as keyof typeof next] === value
  );
  return { ...checked, ...Object.fromEntries(unchanged) };
}

function createMapEditorDraftStore(mapId: string): MapEditorDraftStoreApi {
  const storageKey = getMapEditorDraftStorageKey(mapId);

  return createStore<MapEditorDraftStoreState>()(
    persist(
      (set) => ({
        ...createInitialDraftState(),
        replaceDraft: (nextDraft) => {
          const nextMapState = AdvancedMapAnalyticsUrlStateSchema.parse(nextDraft.mapState);
          const nextUpdatedAt =
            typeof nextDraft.updatedAt === 'string' ? nextDraft.updatedAt : new Date().toISOString();

          set({
            mapState: nextMapState,
            mapDescription: nextDraft.mapDescription,
            updatedAt: nextUpdatedAt,
          });
        },
        updateMapState: (updater) => {
          set((state) => {
            const nextState =
              typeof updater === 'function'
                ? updater(state.mapState)
                : updater;

            const checkedNextState = AdvancedMapAnalyticsUrlStateSchema.parse(nextState);

            return {
              mapState: keepUnchangedParts(state.mapState, nextState, checkedNextState),
              updatedAt: new Date().toISOString(),
            };
          });
        },
        updateMapDescription: (nextMapDescription) => {
          set({
            mapDescription: nextMapDescription,
            updatedAt: new Date().toISOString(),
          });
        },
        // Not a change to the map: the draft's time stays.
        setOpenedTitle: (title) => {
          set({ openedTitle: title });
        },
        clearDraft: () => {
          // Reset in-memory state (persist middleware will write to storage)
          // then explicitly remove the storage entry. The intermediate persist
          // write is redundant but harmless — the remove ensures a clean slate
          // even if the middleware write is deferred or batched.
          set(createInitialDraftState());
          removeSafeSessionStorageItem(storageKey);
        },
      }),
      {
        name: storageKey,
        version: 1,
        storage: createJSONStorage(createSafeSessionStateStorage),
        partialize: ({ mapState, mapDescription, updatedAt, openedTitle }) => ({
          mapState,
          mapDescription,
          updatedAt,
          openedTitle,
        }),
        merge: (persistedState, currentState) => ({
          ...currentState,
          ...normalizePersistedDraft(persistedState, currentState),
        }),
      }
    )
  );
}

function getOrCreateMapEditorDraftStore(mapId: string): MapEditorDraftStoreApi {
  const normalizedMapId = mapId.trim();

  if (!mapEditorDraftStoreByMapId.has(normalizedMapId)) {
    mapEditorDraftStoreByMapId.set(normalizedMapId, createMapEditorDraftStore(normalizedMapId));
  }

  const store = mapEditorDraftStoreByMapId.get(normalizedMapId);
  if (!store) {
    throw new Error('Failed to initialize map editor draft store.');
  }

  return store;
}

export function useMapEditorDraftStore<T>(
  mapId: string,
  selector: (state: MapEditorDraftStoreState) => T
): T {
  const user = useOptionalUser();
  const draftStore = getOrCreateMapEditorDraftStore(JSON.stringify([user?.id ?? null, mapId]));
  return useSyncExternalStore(
    draftStore.subscribe,
    () => selector(draftStore.getState()),
    () => selector(draftStore.getState())
  );
}

