import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { noteKey, resetNewestKeyForTests } from '@/lib/disclosure-key'
import { clearedPurchase, clearedRender, CLOSED_RENDERS, contextAround, DISCLOSURE_AS_OF } from './purchase-search-eligibility.fixture'

const search = vi.hoisted(() => ({ open: true }))
vi.mock('./purchase-records-search', () => ({
  get PURCHASE_RECORDS_IN_SEARCH() {
    return search.open
  },
}))

const { isPurchaseInSearch } = await import('./purchase-search-eligibility')

describe('whether a direct purchase’s page is open to search', () => {
  beforeEach(() => {
    search.open = true
    resetNewestKeyForTests()
  })
  afterEach(() => resetNewestKeyForTests())

  it('opens a whole page of the current release, it and every neighbour shown cleared by the API', () => {
    const render = clearedRender()
    expect(isPurchaseInSearch(render)).toBe(true)
    // Its own row stands among them with no clearance of its own: the purchase's is its.
    const own = render.context?.others.find((other) => other.id === render.id)
    expect(own).toBeDefined()
    expect(own?.searchClearedUnder).toBeUndefined()
    expect(render.context?.others).toHaveLength(3)
  })

  it('accepts an empty list or a record without an applicable list', () => {
    expect(isPurchaseInSearch(clearedRender({}, { context: contextAround(clearedPurchase(), {}, { others: [] }) }))).toBe(true)
    expect(isPurchaseInSearch(clearedRender({ published: null, finalized: null }, { context: null }))).toBe(true)
  })

  it.each(Object.entries(CLOSED_RENDERS))('stays closed on %s', (_name, render) => {
    expect(isPurchaseInSearch(render)).toBe(false)
  })

  it('stays closed with no render at all', () => {
    expect(isPurchaseInSearch(undefined)).toBe(false)
  })

  it('asks every neighbour, not the first', () => {
    const context = contextAround(clearedPurchase())
    for (const at of [0, 2]) {
      const others = context.others.map((other, index) => (index === at ? { ...other, searchClearedUnder: undefined } : other))
      expect(isPurchaseInSearch(clearedRender({}, { context: { ...context, others } })), `row ${at}`).toBe(false)
    }
  })

  it('closes a render read under an older disclosure publication than one seen since', () => {
    noteKey(DISCLOSURE_AS_OF)
    expect(isPurchaseInSearch(clearedRender())).toBe(true)
    noteKey('2026-11-19T02:00:00Z')
    expect(isPurchaseInSearch(clearedRender())).toBe(false)
  })

  it('opens nothing while the switch is off', () => {
    search.open = false
    expect(isPurchaseInSearch(clearedRender())).toBe(false)
  })
})
