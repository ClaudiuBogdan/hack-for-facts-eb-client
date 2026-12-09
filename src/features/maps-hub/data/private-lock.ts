import { useCallback, useSyncExternalStore } from 'react';

// Series whose switch to „Privată" the server refused (a public map uses them), for this visit only.
const refused = new Set<string>();
const listeners = new Set<() => void>();

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

const serverSnapshot = () => false;

export function markPrivateRefused(datasetId: string): void {
  if (refused.has(datasetId)) return;
  refused.add(datasetId);
  for (const listener of listeners) listener();
}

/** After a map's visibility change or delete succeeds, a refused series may be free again. */
export function clearPrivateLocks(): void {
  if (refused.size === 0) return;
  refused.clear();
  for (const listener of listeners) listener();
}

export function usePrivateLocked(datasetId: string | null): boolean {
  const getSnapshot = useCallback(() => datasetId !== null && refused.has(datasetId), [datasetId]);
  return useSyncExternalStore(subscribe, getSnapshot, serverSnapshot);
}
