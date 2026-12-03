// Test fixtures for the PNRR share image: the active release and the `/pnrr` overview as the web server's release model
// builds it, with only the fields the image reads. Figures from production's /pnrr on 3 Dec 2026.
import type { PnrrLiveRelease } from '@/schemas/pnrr-live'
import type { PnrrShareImageFacts, PnrrShareOverview } from './pnrr'

export const PNRR_FIXTURE_RELEASE_ID = 'pnrr-release-v1:mipe-20261015T000000Z'

export function pnrrFixtureRelease(releaseId = PNRR_FIXTURE_RELEASE_ID, state: PnrrLiveRelease['state'] = 'degraded'): PnrrLiveRelease {
  return {
    releaseId,
    releaseKind: 'mipe_scoped',
    state,
    sourceSnapshotAt: '2026-10-15T00:00:00Z',
    completedAt: '2026-11-14T11:00:00Z',
    limitation: 'ORDS payment facts are withheld in this release.',
    lanes: [
      { lane: 'mipe_projects', state: 'served', asOf: '2026-10-15T00:00:00Z', suspended: false, reasonCodes: [] },
      { lane: 'mipe_indicators', state: 'served', asOf: '2026-10-01T00:00:00Z', suspended: false, reasonCodes: [] },
      { lane: 'ords_payments_capture', state: 'abstained', asOf: '2026-11-13 06:17:28+00', suspended: false, reasonCodes: ['payment_policy_pending'] },
    ],
  }
}

export function pnrrFixtureOverview({
  releaseId = PNRR_FIXTURE_RELEASE_ID,
  official = 20_110_000_000,
  projectCount = 21_710,
  rawTotalValue = 108_370_000_000,
}: { readonly releaseId?: string; readonly official?: number | null; readonly projectCount?: number; readonly rawTotalValue?: number } = {}): PnrrShareOverview {
  return {
    fileSetId: releaseId,
    meta: { officialAllocatedTotalEur: official },
    overview: {
      aggregates: { projectCount, completedCount: 8_242, rawTotalValue, completedValue: rawTotalValue * 0.3398 },
      topComponents: [
        { prefix: 'C4', label: 'Transport sustenabil', pct: 26.43 },
        { prefix: 'C15', label: 'Educație', pct: 13.26 },
        { prefix: 'C5', label: 'Valul Renovării', pct: 10.43 },
        { prefix: 'C9', label: 'Suport pentru sectorul privat și CDI', pct: 9.47 },
        { prefix: 'C10', label: 'Fondul local', pct: 8.74 },
      ],
    },
  }
}

export function pnrrFixtureFacts(options: Parameters<typeof pnrrFixtureOverview>[0] = {}): PnrrShareImageFacts {
  return { release: pnrrFixtureRelease(options.releaseId), overview: pnrrFixtureOverview(options) }
}
