import { describe, expect, it } from 'vitest'
import { parseAppSearch } from '@/lib/router-search-codec'
import { alertUrlStateSchema, newAlertSearchSchema } from './alerts-search'

/** As the router reads an address of the alert pages: a failure here is a 500 for the whole page. */
const read = (schema: typeof newAlertSearchSchema | typeof alertUrlStateSchema, query: string) => schema.safeParse(parseAppSearch(query))

describe('the alert pages at an address with an unknown setting', () => {
  it('open on their first view, in the mode for editing, and copy from nothing', () => {
    expect(read(newAlertSearchSchema, '?view=wrong').data).toMatchObject({ view: 'overview' })
    expect(read(newAlertSearchSchema, '?copyFrom=123').data).toMatchObject({ view: 'overview', copyFrom: undefined })
    expect(read(alertUrlStateSchema, '?view=wrong&mode=wrong').data).toMatchObject({ view: 'overview', mode: 'edit' })
  })

  it('keep the settings they know', () => {
    expect(read(newAlertSearchSchema, '?view=filters&copyFrom=abc').data).toMatchObject({ view: 'filters', copyFrom: 'abc' })
    expect(read(alertUrlStateSchema, '?view=history&mode=create').data).toMatchObject({ view: 'history', mode: 'create' })
  })
})
