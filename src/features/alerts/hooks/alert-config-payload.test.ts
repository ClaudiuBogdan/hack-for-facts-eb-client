import { describe, expect, it } from 'vitest'


import { buildAlertConfigPayload } from './useAlertsApi'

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
})
