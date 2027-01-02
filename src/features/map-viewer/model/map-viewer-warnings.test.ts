import { describe, expect, it } from 'vitest'
import { warningText } from './map-viewer-warnings'

const coverage = (details: Record<string, unknown>) => warningText({ type: 'BUDGET_MAP_COVERAGE', message: 'Some selected budgets or normalization years have no eligible map value.', details })

describe('warningText', () => {
  it('reads a known code in the site’s words, not the library’s message', () => {
    expect(warningText({ type: 'divide_by_zero', message: 'Division by zero in calc-1' })).toBe('Some values divide by zero and are left out.')
    expect(warningText({ type: 'value_filter_no_matches', message: 'Value filters excluded all UAT rows.' })).toBe("The map's filters leave out every UAT.")
  })

  it.each(['INS_MAP_SELECTION_REFUSED', 'BUDGET_MAP_SELECTION_REFUSED'])('calls a refused series unavailable, never without data (%s)', (type) => {
    expect(warningText({ type, message: 'The selection is refused.' })).toBe('Serie indisponibilă')
  })

  it('keeps an unknown code’s message as it came', () => {
    expect(warningText({ type: 'a_new_server_code', message: 'Ceva nou de la server.' })).toBe('Ceva nou de la server.')
  })

  it('drops what only the editor needs', () => {
    expect(warningText({ type: 'bins_large_count', message: 'Large bin count (40) may reduce readability.' })).toBeNull()
  })

  it('says why budgets are not on the map, from the server’s counts', () => {
    expect(coverage({ outsideViewRows: 1, unresolvedRows: 0, unavailableTerritories: [] })).toBe(
      "Some budgets aren't on the map because they belong to a larger territory: a county, a region or Bucharest, which is drawn by sector.",
    )
    expect(coverage({ outsideViewRows: 0, unresolvedRows: 2, unavailableTerritories: [{ code: '1151', missingYears: [2024] }] })).toBe(
      "Some budgets couldn't be matched to a place on the map. 1 place has no value because data is missing for some years.",
    )
  })

  it('says nothing when the server counts nothing', () => {
    expect(coverage({ outsideViewRows: 0, unresolvedRows: 0, unavailableTerritories: [] })).toBeNull()
  })
})
