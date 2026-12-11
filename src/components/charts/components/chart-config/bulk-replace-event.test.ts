import { describe, expect, it } from 'vitest'
import { bulkReplaceEventProperties } from './bulk-replace-event'

describe('the bulk filter replace event (TEL-001, owner 11 December 2026)', () => {
  it('sends what was replaced and how often, never the values (they can be budget-entity codes)', () => {
    expect(bulkReplaceEventProperties('entity_cuis', 3)).toEqual({ action: 'bulk_filter_replace', field: 'entity_cuis', occurrences: 3 })
  })
})
