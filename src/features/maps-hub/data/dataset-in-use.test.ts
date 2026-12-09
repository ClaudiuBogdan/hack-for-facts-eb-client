import { afterEach, describe, expect, it, vi } from 'vitest';

import { AdvancedMapDatasetsApiError, updateAdvancedMapDatasetMetadata } from '@/features/advanced-map-datasets/api/advanced-map-datasets-api';
import { isDatasetInUseError, readDatasetInUse } from './dataset-in-use';

vi.mock('@/lib/auth', () => ({ hasAuthSession: async () => true }));
vi.mock('@/config/env', () => ({ getApiBaseUrl: () => 'https://api.example.com' }));

function inUse(details?: unknown) {
  return new AdvancedMapDatasetsApiError('Dataset is still referenced by existing maps', 400, undefined, details, 'DatasetInUseError');
}

async function refusalFromServer(body: unknown): Promise<unknown> {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify(body), { status: 400 })));
  return updateAdvancedMapDatasetMetadata('d1', { visibility: 'private' }).catch((error: unknown) => error);
}

describe('dataset in use', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('keeps the map ids only, one per map, in the server order', () => {
    const error = inUse({
      referencingMaps: [
        { mapId: 'm1', title: 'A', snapshotId: 's1' },
        { mapId: 'm1', title: 'A', snapshotId: 's2' },
        { mapId: 'm2', title: 'B', snapshotId: null },
      ],
    });
    expect(isDatasetInUseError(error)).toBe(true);
    expect(readDatasetInUse(error)).toEqual({ mapIds: ['m1', 'm2'] });
  });

  it('a refusal without details is in use without maps', () => {
    const patchError = inUse();
    expect(isDatasetInUseError(patchError)).toBe(true);
    expect(readDatasetInUse(patchError)).toEqual({ mapIds: [] });
  });

  it('skips entries without a map id', () => {
    const error = inUse({ referencingMaps: [{ title: 'No id' }, null, 'm9', { mapId: '' }, { mapId: 'm3', title: null }] });
    expect(readDatasetInUse(error)).toEqual({ mapIds: ['m3'] });
  });

  it('reads the server PATCH refusal (to private) as in use without maps', async () => {
    const error = await refusalFromServer({
      ok: false,
      error: 'DatasetInUseError',
      message: 'Dataset is referenced by public maps and cannot be made private',
    });
    expect(error).toBeInstanceOf(AdvancedMapDatasetsApiError);
    expect(isDatasetInUseError(error)).toBe(true);
    expect(readDatasetInUse(error)).toEqual({ mapIds: [] });
  });

  it('reads the server DELETE refusal as the maps that use the series', async () => {
    const error = await refusalFromServer({
      ok: false,
      error: 'DatasetInUseError',
      message: 'Dataset is still referenced by existing maps',
      details: {
        referencingMaps: [
          { mapId: 'm1', title: 'Hartă A', snapshotId: 's2' },
          { mapId: 'm1', title: 'Hartă A', snapshotId: 's1' },
          { mapId: 'm2', title: 'Hartă B', snapshotId: 's3' },
        ],
      },
    });
    expect(isDatasetInUseError(error)).toBe(true);
    expect(readDatasetInUse(error)).toEqual({ mapIds: ['m1', 'm2'] });
    expect(JSON.stringify((error as { details?: unknown }).details)).not.toContain('Hartă');
  });

  it('is not in use for any other failure', () => {
    const other = new AdvancedMapDatasetsApiError('Bad', 400, 'FST_ERR_VALIDATION');
    expect(isDatasetInUseError(other)).toBe(false);
    expect(readDatasetInUse(other)).toBeNull();
    expect(isDatasetInUseError(new Error('DatasetInUseError'))).toBe(false);
    expect(isDatasetInUseError(null)).toBe(false);
    expect(readDatasetInUse(undefined)).toBeNull();
  });
});
