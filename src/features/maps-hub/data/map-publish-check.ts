import { getAdvancedMapAnalyticsSnapshot } from '@/features/advanced-map-analytics/api/advanced-map-analytics-api';
import { listAdvancedMapDatasets } from '@/features/advanced-map-datasets/api/advanced-map-datasets-api';
import type { AdvancedMapDatasetSummary } from '@/features/advanced-map-datasets/api/schemas';

const PAGE_SIZE = 100;
const MAX_PAGES = 10;

async function listOwnSeries(): Promise<readonly AdvancedMapDatasetSummary[]> {
  const summaries: AdvancedMapDatasetSummary[] = [];
  for (let page = 0; page < MAX_PAGES; page += 1) {
    const connection = await listAdvancedMapDatasets({ limit: PAGE_SIZE, offset: summaries.length });
    summaries.push(...connection.nodes);
    if (!connection.pageInfo.hasNextPage || connection.nodes.length === 0) break;
  }
  return summaries;
}

/**
 * Called after the server refused to publish a map (it names no series): the
 * author's own private series its last saved version uses, in the map's order,
 * each once. A series is matched by `datasetId` or by `datasetPublicId` against
 * the author's series; someone else's series is not named. Reads the saved
 * version and the author's series list, fresh and without retry; any failed
 * read rejects.
 */
export async function findPrivateSeriesInMap(input: {
  readonly mapId: string;
  readonly lastSnapshotId: string;
}): Promise<readonly { readonly id: string; readonly title: string }[]> {
  const [snapshot, ownSeries] = await Promise.all([getAdvancedMapAnalyticsSnapshot(input.mapId, input.lastSnapshotId), listOwnSeries()]);

  const named: { readonly id: string; readonly title: string }[] = [];
  for (const series of snapshot.config.series) {
    if (series.type !== 'uploaded-map-dataset') continue;
    const own = ownSeries.find(
      (summary) =>
        (series.datasetId !== undefined && series.datasetId === summary.id) ||
        (series.datasetPublicId !== undefined && summary.publicId !== null && series.datasetPublicId === summary.publicId)
    );
    if (own === undefined || own.visibility !== 'private' || named.some((entry) => entry.id === own.id)) continue;
    named.push({ id: own.id, title: own.title });
  }
  return named;
}
