// Test fixtures for the PNRR share image: the active release and the `/pnrr` overview as the web server's release model
// builds it, with only the fields the image reads. Figures and days from dev's /pnrr on 24 December 2026.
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
      { lane: 'mipe_indicators', state: 'served', asOf: '2026-10-15T00:00:00Z', suspended: false, reasonCodes: [] },
      { lane: 'ords_payments_capture', state: 'abstained', asOf: '2026-11-13 06:17:28+00', suspended: false, reasonCodes: ['payment_policy_pending'] },
    ],
  }
}

export function pnrrFixtureOverview({
  releaseId = PNRR_FIXTURE_RELEASE_ID,
  official = 20_110_000_000,
  received = 13_270_000_000,
  rawTotalValue = 108_370_000_000,
}: { readonly releaseId?: string; readonly official?: number | null; readonly received?: number | null; readonly rawTotalValue?: number } = {}): PnrrShareOverview {
  return {
    fileSetId: releaseId,
    meta: { officialAllocatedTotalEur: official, officialReceivedTotalEur: received },
    overview: { aggregates: { rawTotalValue } },
  }
}

export function pnrrFixtureFacts(options: Parameters<typeof pnrrFixtureOverview>[0] = {}): PnrrShareImageFacts {
  return { release: pnrrFixtureRelease(options.releaseId), overview: pnrrFixtureOverview(options) }
}
