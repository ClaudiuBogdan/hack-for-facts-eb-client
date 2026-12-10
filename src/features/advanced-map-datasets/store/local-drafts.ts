import { useMemo, useSyncExternalStore } from 'react';
import { safeLocalStorageGetItem } from '@/lib/ssr/storage';
import { clearLocalDatasetSnapshots } from '@/features/advanced-map-datasets/local-snapshots/local-dataset-snapshots-db';
import { DATASET_DRAFT_STORAGE_PREFIX, draftHoldsSomething, forgetAdvancedMapDatasetDraft } from './dataset-editor-draft-store';

/**
 * The new series an author started and has not saved, as this browser keeps them (`dataset-editor-draft-store.ts`
 * writes them to localStorage under `ama-dataset-draft:["<userId>","draft:<id>"]`). The hub lists them under the saved
 * series so none is lost silently.
 */
export interface LocalDraftSummary {
  readonly draftId: string;
  /** As typed, trimmed; empty when the author has not named it. */
  readonly title: string;
  readonly valueCount: number;
  /** ISO; empty when the draft never recorded a change. */
  readonly updatedAt: string;
}

const NO_DRAFTS: readonly LocalDraftSummary[] = [];

function draftResourceKey(userId: string, draftId: string): string {
  return JSON.stringify([userId, `draft:${draftId}`]);
}

/** The draft id of a storage key that belongs to this account's new series, else null. */
function readDraftId(storageKey: string, userId: string): string | null {
  try {
    const parsed: unknown = JSON.parse(storageKey.slice(DATASET_DRAFT_STORAGE_PREFIX.length));
    if (!Array.isArray(parsed) || parsed[0] !== userId || typeof parsed[1] !== 'string' || !parsed[1].startsWith('draft:')) return null;
    return parsed[1].slice('draft:'.length);
  } catch {
    return null;
  }
}

/** The persisted draft (zustand's `{ state, version }`), when it holds something (`draftHoldsSomething`). */
function readSummary(draftId: string, raw: string | null): LocalDraftSummary | null {
  if (raw === null) return null;
  try {
    const state = (JSON.parse(raw) as { readonly state?: unknown }).state;
    if (!draftHoldsSomething(state)) return null;
    const { title, rows, updatedAt } = state as { readonly title?: unknown; readonly rows?: unknown; readonly updatedAt?: unknown };
    return {
      draftId,
      title: typeof title === 'string' ? title.trim() : '',
      valueCount: Array.isArray(rows) ? rows.length : 0,
      updatedAt: typeof updatedAt === 'string' ? updatedAt : '',
    };
  } catch {
    return null;
  }
}

function draftStorageKeys(): readonly string[] {
  try {
    const keys: string[] = [];
    for (let index = 0; index < window.localStorage.length; index += 1) {
      const key = window.localStorage.key(index);
      if (key?.startsWith(DATASET_DRAFT_STORAGE_PREFIX)) keys.push(key);
    }
    return keys;
  } catch {
    return [];
  }
}

/** This account's unsaved new series that hold something, the latest change first. */
export function listLocalDrafts(userId: string): readonly LocalDraftSummary[] {
  if (typeof window === 'undefined') return NO_DRAFTS;
  const drafts: LocalDraftSummary[] = [];
  for (const key of draftStorageKeys()) {
    const draftId = readDraftId(key, userId);
    const summary = draftId === null ? null : readSummary(draftId, safeLocalStorageGetItem(key));
    if (summary) drafts.push(summary);
  }
  return drafts.sort((first, second) => second.updatedAt.localeCompare(first.updatedAt));
}

// A counter that moves when the drafts may have changed: in another tab (the `storage` event) or here (a discard).
let version = 0;
const listeners = new Set<() => void>();

function changed() {
  version += 1;
  for (const listener of listeners) listener();
}

function onStorage(event: StorageEvent) {
  if (event.key === null || event.key.startsWith(DATASET_DRAFT_STORAGE_PREFIX)) changed();
}

function subscribe(listener: () => void): () => void {
  if (listeners.size === 0) window.addEventListener('storage', onStorage);
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) window.removeEventListener('storage', onStorage);
  };
}

const readVersion = () => version;
/** The server, and the render that hydrates, know no storage. */
const readNoVersion = () => -1;

/** The account's drafts, read again on each change; none on the server or for no account. */
export function useLocalDrafts(userId: string | null): readonly LocalDraftSummary[] {
  const current = useSyncExternalStore(subscribe, readVersion, readNoVersion);
  return useMemo(() => (userId === null || current < 0 ? NO_DRAFTS : listLocalDrafts(userId)), [userId, current]);
}

/** Drops the draft (its storage key, its in-memory store, its local snapshots), then tells this tab's lists. */
export async function discardLocalDraft({ userId, draftId }: { readonly userId: string; readonly draftId: string }): Promise<void> {
  const resourceKey = draftResourceKey(userId, draftId);
  forgetAdvancedMapDatasetDraft(resourceKey);
  // The draft itself is gone; snapshots the database could not clear are only stale history.
  await clearLocalDatasetSnapshots(resourceKey).catch(() => undefined);
  changed();
}
