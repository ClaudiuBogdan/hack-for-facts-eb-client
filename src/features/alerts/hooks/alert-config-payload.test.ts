import { describe, expect, it } from 'vitest'


import { buildAlertConfigPayload, mapNotificationToAlert } from './useAlertsApi'
import { withTransferExclusion } from '@/lib/transfer-exclusion'

import type { Alert } from '@/schemas/alerts'

const alert = (filter: Record<string, unknown>) =>
  ({ id: 'a1', title: 'Alert', conditions: [], seriesType: 'analytics', filter }) as unknown as Alert

describe('alert config payload (BUD-1WE7)', () => {
  it('saves no transfer exclusion by default', () => {
    const payload = buildAlertConfigPayload(alert({ account_category: 'ch' })) as { filter: Record<string, unknown> }
    expect(payload.filter).toEqual({ account_category: 'ch' })
  })

  it('saves the option as set, for the server to apply', () => {
    const payload = buildAlertConfigPayload(alert({ account_category: 'vn', exclude_transfers: true })) as {
      filter: Record<string, unknown>
    }
    expect(payload.filter).toEqual({ account_category: 'vn', exclude_transfers: true })
  })

  it('reopens with the option as saved, and Include keeps a manual 51.01', () => {
    const saved = buildAlertConfigPayload(
      alert({ account_category: 'ch', exclude_transfers: true, exclude: { economic_prefixes: ['51.01'] } }),
    )
    const reopened = mapNotificationToAlert({
      id: 'n1',
      notificationType: 'alert_series_analytics',
      isActive: true,
      config: saved,
    } as never)
    expect(reopened.filter?.exclude_transfers).toBe(true)
    expect(withTransferExclusion(reopened.filter!, false)).toEqual({
      account_category: 'ch',
      exclude: { economic_prefixes: ['51.01'] },
    })
  })
})
