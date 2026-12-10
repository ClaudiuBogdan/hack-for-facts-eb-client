export const DATASET_IN_USE_ERROR = 'DatasetInUseError';

export interface DatasetInUse {
  readonly mapIds: readonly string[];
}

function asRecord(value: unknown): Readonly<Record<string, unknown>> | null {
  return typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : null;
}

/** The server's refusal of a delete (the series is in a saved version of some map) or of a switch to private (a public map uses it). */
export function isDatasetInUseError(error: unknown): boolean {
  return asRecord(error)?.type === DATASET_IN_USE_ERROR;
}

/**
 * The ids of the maps a refusal names, one per map (the server lists every
 * saved version), in the server's order. A switch to private is refused
 * without them: `{ mapIds: [] }`. The refusal lists other authors' maps too, so
 * its details must never be logged or reported.
 */
export function readDatasetInUse(error: unknown): DatasetInUse | null {
  if (!isDatasetInUseError(error)) return null;
  const entries = asRecord(asRecord(error)?.details)?.referencingMaps;
  if (!Array.isArray(entries)) return { mapIds: [] };

  const mapIds: string[] = [];
  for (const entry of entries) {
    const mapId = asRecord(entry)?.mapId;
    if (typeof mapId === 'string' && mapId.length > 0 && !mapIds.includes(mapId)) mapIds.push(mapId);
  }
  return { mapIds };
}
