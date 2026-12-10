import { useSyncExternalStore } from 'react';
import { createStore, type StoreApi } from 'zustand/vanilla';
import { createJSONStorage, persist } from 'zustand/middleware';
import {
  convertStoredDraftRowNumbers,
  createEmptyAdvancedMapDatasetDraft,
  getAdvancedMapDatasetPayloadType,
  hasAdvancedMapDatasetPayloadDraftData,
  type AdvancedMapDatasetDraft,
} from '@/features/advanced-map-datasets/types';
import { readNumber } from '@/features/advanced-map-datasets/utils/read-number';
import {
  getSafeSessionStorageItem,
  removeSafeSessionStorageItem,
  setSafeSessionStorageItem,
} from '@/features/advanced-map-analytics/storage/safe-session-storage';
import { safeLocalStorageGetItem, safeLocalStorageRemoveItem, safeLocalStorageSetItem } from '@/lib/ssr/storage';

interface DatasetEditorDraftStoreState extends AdvancedMapDatasetDraft {
  replaceDraft: (draft: AdvancedMapDatasetDraft) => void;
  updateDraft: (updater: AdvancedMapDatasetDraft | ((draft: AdvancedMapDatasetDraft) => AdvancedMapDatasetDraft)) => void;
  clearDraft: () => void;
}

type PersistedDatasetDraft = Pick<
  AdvancedMapDatasetDraft,
  | 'resourceKey'
  | 'draftId'
  | 'datasetId'
  | 'publicId'
  | 'metadata'
  | 'title'
  | 'description'
  | 'markdown'
  | 'unit'
  | 'visibility'
  | 'updatedAt'
> & {
  rows: AdvancedMapDatasetDraft['rows'];
};

type DatasetEditorDraftStoreApi = StoreApi<DatasetEditorDraftStoreState>;

const datasetDraftStoreByResourceKey = new Map<string, DatasetEditorDraftStoreApi>();

export const DATASET_DRAFT_STORAGE_PREFIX = 'ama-dataset-draft:';

export function getAdvancedMapDatasetDraftStorageKey(resourceKey: string): string {
  return `${DATASET_DRAFT_STORAGE_PREFIX}${resourceKey.trim()}`;
}

/** The storage both kinds of draft use: synchronous, so a migration can read, write and remove in one go. */
interface DraftStorage {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
  removeItem: (key: string) => void;
}

const sessionDraftStorage: DraftStorage = {
  getItem: getSafeSessionStorageItem,
  setItem: setSafeSessionStorageItem,
  removeItem: removeSafeSessionStorageItem,
};

const hasText = (value: unknown): boolean => typeof value === 'string' && value.trim() !== '';

/**
 * A new draft worth keeping, and listing in the hub: it has a title, a unit, a description, the long text or a value
 * (only filled rows are persisted). `state` is the persisted draft (zustand's `state`).
 */
export function draftHoldsSomething(state: unknown): boolean {
  if (typeof state !== 'object' || state === null) return false;
  const { title, unit, description, markdown, rows } = state as Readonly<Record<string, unknown>>;
  return hasText(title) || hasText(unit) || hasText(description) || hasText(markdown) || (Array.isArray(rows) && rows.length > 0);
}

function holdsSomething(value: string): boolean {
  try {
    return draftHoldsSomething((JSON.parse(value) as { readonly state?: unknown }).state);
  } catch {
    return true;
  }
}

function removeLocalDraftItem(key: string): void {
  safeLocalStorageRemoveItem(key);
  removeSafeSessionStorageItem(key);
}

/**
 * localStorage, so the draft survives a closed tab, and only while it holds something: a draft opened and left
 * empty leaves no key behind. Where it cannot be written the session storage (and its in-memory fallback, which
 * warns the author) keeps the draft; reading falls back to it too, which also finds a draft written there before
 * drafts moved to localStorage.
 */
const localDraftStorage: DraftStorage = {
  getItem: (key) => safeLocalStorageGetItem(key) ?? getSafeSessionStorageItem(key),
  setItem: (key, value) => {
    if (!holdsSomething(value)) removeLocalDraftItem(key);
    else if (!safeLocalStorageSetItem(key, value)) setSafeSessionStorageItem(key, value);
  },
  removeItem: removeLocalDraftItem,
};

/**
 * A new series not saved yet: `[userId, 'draft:<id>']`, the user null while the account is not known. Null for any
 * other key (a saved series' edits are `[userId, 'dataset:<id>']`).
 */
export function readNewDraftResourceKey(resourceKey: string): { readonly userId: string | null } | null {
  try {
    const parsed: unknown = JSON.parse(resourceKey);
    return Array.isArray(parsed) && (typeof parsed[0] === 'string' || parsed[0] === null) && typeof parsed[1] === 'string' && parsed[1].startsWith('draft:')
      ? { userId: parsed[0] }
      : null;
  } catch {
    return null;
  }
}

/**
 * A new series of a signed-in author is kept in localStorage, where the hub lists it; every other key (a saved
 * series' edits, a draft built before the account is known) stays in sessionStorage.
 */
function isLocalDraftResourceKey(resourceKey: string): boolean {
  return typeof readNewDraftResourceKey(resourceKey)?.userId === 'string';
}

function draftStorageFor(resourceKey: string): DraftStorage {
  return isLocalDraftResourceKey(resourceKey) ? localDraftStorage : sessionDraftStorage;
}

function mergePersistedRows(
  persistedRows: AdvancedMapDatasetDraft['rows'],
  currentRows: AdvancedMapDatasetDraft['rows']
): AdvancedMapDatasetDraft['rows'] {
  if (!Array.isArray(persistedRows) || persistedRows.length === 0) {
    return currentRows;
  }

  if (!Array.isArray(currentRows) || currentRows.length === 0) {
    return [...persistedRows];
  }

  const persistedRowsBySirutaCode = new Map(
    persistedRows.map((row) => [row.sirutaCode, row])
  );
  const mergedRows = currentRows.map((currentRow) => {
    const persistedRow = persistedRowsBySirutaCode.get(currentRow.sirutaCode);
    return persistedRow ?? currentRow;
  });
  const mergedSirutaCodes = new Set(mergedRows.map((row) => row.sirutaCode));

  for (const persistedRow of persistedRows) {
    if (!mergedSirutaCodes.has(persistedRow.sirutaCode)) {
      mergedRows.push(persistedRow);
    }
  }

  return mergedRows;
}

function buildRowsBySirutaCode(rows: AdvancedMapDatasetDraft['rows']): Record<string, AdvancedMapDatasetDraft['rows'][number]> {
  return Object.fromEntries(rows.map((row) => [row.sirutaCode, row]));
}

function normalizePersistedDraft(
  persistedDraft: unknown,
  currentDraft: DatasetEditorDraftStoreState
): AdvancedMapDatasetDraft {
  if (typeof persistedDraft !== 'object' || persistedDraft === null) {
    return currentDraft;
  }

  const record = persistedDraft as Partial<PersistedDatasetDraft>;
  const mergedRows = Array.isArray(record.rows)
    ? mergePersistedRows(record.rows, currentDraft.rows)
    : currentDraft.rows;

  return {
    ...currentDraft,
    ...(typeof record.resourceKey === 'string' ? { resourceKey: record.resourceKey } : {}),
    ...(typeof record.datasetId === 'string' || record.datasetId === null
      ? { datasetId: record.datasetId ?? null }
      : {}),
    ...(typeof record.publicId === 'string' || record.publicId === null
      ? { publicId: record.publicId ?? null }
      : {}),
    ...(typeof record.metadata === 'object' && record.metadata !== null
      ? { metadata: record.metadata }
      : {}),
    ...(typeof record.title === 'string' ? { title: record.title } : {}),
    ...(typeof record.description === 'string' ? { description: record.description } : {}),
    ...(typeof record.markdown === 'string' ? { markdown: record.markdown } : {}),
    ...(typeof record.unit === 'string' ? { unit: record.unit } : {}),
    ...(record.visibility === 'private' || record.visibility === 'unlisted' || record.visibility === 'public'
      ? { visibility: record.visibility }
      : {}),
    ...(Array.isArray(record.rows)
      ? {
          rows: mergedRows,
          rowsBySirutaCode: buildRowsBySirutaCode(mergedRows),
        }
      : {}),
    ...(typeof record.updatedAt === 'string' || record.updatedAt === null
      ? { updatedAt: record.updatedAt ?? null }
      : {}),
  };
}

function getPersistableRows(rows: AdvancedMapDatasetDraft['rows']): AdvancedMapDatasetDraft['rows'] {
  return rows.filter((row) => {
    const valueNumber =
      typeof row.valueNumber === 'string'
        ? row.valueNumber
        : (row.rawValue ?? row.valueText ?? '');

    return valueNumber.trim() !== '' || getAdvancedMapDatasetPayloadType(row) !== '';
  }).map((row) => {
    const valueNumber =
      typeof row.valueNumber === 'string'
        ? row.valueNumber
        : (row.rawValue ?? row.valueText ?? '');

    return {
      ...row,
      valueNumber,
      rawValue: valueNumber,
      valueText: valueNumber,
      value: valueNumber,
      parsedNumericValue: readNumber({ text: valueNumber })?.value ?? null,
      isEmpty: valueNumber.trim() === '' && row.valueJson === null && !hasAdvancedMapDatasetPayloadDraftData(row.payloadDraft),
    };
  });
}

/**
 * Version 2 keeps each value in the form the field shows („1,234”). A draft persisted before (version 1) holds the old
 * form, which the old parser read as dot-decimal: its values are converted, so „1.234” stays one point two three four.
 */
const PERSISTED_DRAFT_VERSION = 2;

function migratePersistedDraft(persistedState: unknown, version: number): unknown {
  if (version >= PERSISTED_DRAFT_VERSION || typeof persistedState !== 'object' || persistedState === null) {
    return persistedState;
  }

  const { rows } = persistedState as { readonly rows?: unknown };
  return Array.isArray(rows) ? { ...persistedState, rows: rows.map(convertStoredDraftRowNumbers) } : persistedState;
}

function createPersistedDatasetDraft(state: DatasetEditorDraftStoreState): PersistedDatasetDraft {
  const persistedRows = getPersistableRows(state.rows);

  return {
    resourceKey: state.resourceKey,
    draftId: state.draftId,
    datasetId: state.datasetId,
    publicId: state.publicId,
    metadata: state.metadata,
    title: state.title,
    description: state.description,
    markdown: state.markdown,
    unit: state.unit,
    visibility: state.visibility,
    rows: persistedRows,
    updatedAt: state.updatedAt,
  };
}

function createDraftSnapshot(
  state: DatasetEditorDraftStoreState,
  resourceKey: string = state.resourceKey
): AdvancedMapDatasetDraft {
  return {
    resourceKey,
    draftId: state.draftId,
    datasetId: state.datasetId,
    publicId: state.publicId,
    metadata: state.metadata,
    title: state.title,
    description: state.description,
    markdown: state.markdown,
    unit: state.unit,
    visibility: state.visibility,
    rows: state.rows,
    rowsBySirutaCode: state.rowsBySirutaCode,
    updatedAt: state.updatedAt,
  };
}

function createDatasetEditorDraftStore(resourceKey: string): DatasetEditorDraftStoreApi {
  const storageKey = getAdvancedMapDatasetDraftStorageKey(resourceKey);
  const storage = draftStorageFor(resourceKey);

  return createStore<DatasetEditorDraftStoreState>()(
    persist(
      (set) => ({
        ...createEmptyAdvancedMapDatasetDraft(resourceKey),
        replaceDraft: (draft) => {
          set((state) => ({
            ...state,
            ...draft,
            updatedAt: draft.updatedAt ?? state.updatedAt ?? null,
          }));
        },
        updateDraft: (updater) => {
          set((state) => {
            const nextState = typeof updater === 'function' ? updater(state) : updater;

            return {
              ...state,
              ...nextState,
              updatedAt: new Date().toISOString(),
            };
          });
        },
        clearDraft: () => {
          set(createEmptyAdvancedMapDatasetDraft(resourceKey) as DatasetEditorDraftStoreState);
          storage.removeItem(storageKey);
        },
      }),
      {
        name: storageKey,
        version: PERSISTED_DRAFT_VERSION,
        migrate: (persistedState, version) => migratePersistedDraft(persistedState, version) as DatasetEditorDraftStoreState,
        storage: createJSONStorage(() => storage),
        partialize: (state) => createPersistedDatasetDraft(state),
        merge: (persistedState, currentState) => ({
          ...currentState,
          ...normalizePersistedDraft(persistedState, currentState),
        }),
      }
    )
  );
}

function getOrCreateDatasetDraftStore(resourceKey: string): DatasetEditorDraftStoreApi {
  const normalizedResourceKey = resourceKey.trim();

  if (!datasetDraftStoreByResourceKey.has(normalizedResourceKey)) {
    datasetDraftStoreByResourceKey.set(normalizedResourceKey, createDatasetEditorDraftStore(normalizedResourceKey));
  }

  const store = datasetDraftStoreByResourceKey.get(normalizedResourceKey);
  if (!store) {
    throw new Error('Failed to initialize dataset draft store.');
  }

  return store;
}

export function migrateAdvancedMapDatasetDraftStorage(fromResourceKey: string, toResourceKey: string): void {
  const normalizedFromResourceKey = fromResourceKey.trim();
  const normalizedToResourceKey = toResourceKey.trim();

  if (normalizedFromResourceKey === normalizedToResourceKey) {
    return;
  }

  const fromStorageKey = getAdvancedMapDatasetDraftStorageKey(normalizedFromResourceKey);
  const toStorageKey = getAdvancedMapDatasetDraftStorageKey(normalizedToResourceKey);
  const fromStorage = draftStorageFor(normalizedFromResourceKey);
  const toStorage = draftStorageFor(normalizedToResourceKey);
  const persisted = fromStorage.getItem(fromStorageKey);

  if (persisted !== null) {
    try {
      const parsed = JSON.parse(persisted) as {
        state?: AdvancedMapDatasetDraft;
        version?: number;
      };

      if (parsed && typeof parsed === 'object' && parsed.state) {
        parsed.state = {
          ...parsed.state,
          resourceKey: normalizedToResourceKey,
        };
        toStorage.setItem(toStorageKey, JSON.stringify(parsed));
      } else {
        toStorage.setItem(toStorageKey, persisted);
      }
    } catch {
      toStorage.setItem(toStorageKey, persisted);
    }
    fromStorage.removeItem(fromStorageKey);
  }

  const fromStore = datasetDraftStoreByResourceKey.get(normalizedFromResourceKey);
  if (persisted === null && fromStore === undefined) {
    return;
  }

  datasetDraftStoreByResourceKey.delete(normalizedFromResourceKey);
  datasetDraftStoreByResourceKey.delete(normalizedToResourceKey);

  if (fromStore !== undefined) {
    const migratedStore = createDatasetEditorDraftStore(normalizedToResourceKey);
    migratedStore
      .getState()
      .replaceDraft(createDraftSnapshot(fromStore.getState(), normalizedToResourceKey));
    datasetDraftStoreByResourceKey.set(normalizedToResourceKey, migratedStore);
  }
}

/** The draft as it stands now (read from storage first if this key was not open yet), e.g. for a save. */
export function getDatasetEditorDraft(resourceKey: string): AdvancedMapDatasetDraft {
  return createDraftSnapshot(getOrCreateDatasetDraftStore(resourceKey).getState());
}

/** A discarded draft: out of its storage and out of memory, so a page that opens it again starts empty. */
export function forgetAdvancedMapDatasetDraft(resourceKey: string): void {
  const normalizedResourceKey = resourceKey.trim();
  datasetDraftStoreByResourceKey.delete(normalizedResourceKey);
  draftStorageFor(normalizedResourceKey).removeItem(getAdvancedMapDatasetDraftStorageKey(normalizedResourceKey));
}

export function useDatasetEditorDraftStore<T>(
  resourceKey: string,
  selector: (state: DatasetEditorDraftStoreState) => T
): T {
  const store = getOrCreateDatasetDraftStore(resourceKey);

  return useSyncExternalStore(
    store.subscribe,
    () => selector(store.getState()),
    () => selector(store.getState())
  );
}
