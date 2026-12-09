import { renderHook } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import type { MapsHubSearch } from '../navigation/maps-search'
import { useListControls } from './use-list-controls'

type Item = { readonly title: string; readonly updatedAt: string }

const item = (title: string, day = 1): Item => ({ title, updatedAt: `2026-11-${String(day).padStart(2, '0')}T10:00:00Z` })
const titles = (items: readonly Item[]) => items.map((entry) => entry.title)

function controls(items: readonly Item[], search: MapsHubSearch) {
  return renderHook(() => useListControls(items, search)).result.current
}

describe('useListControls', () => {
  it('lists the latest change first by default', () => {
    const result = controls([item('Vechi', 1), item('Nou', 9), item('Mijloc', 5)], {})
    expect(result.sort).toBe('updated')
    expect(titles(result.visible)).toEqual(['Nou', 'Mijloc', 'Vechi'])
  })

  // An English collator reads „Ș” as „S” and puts „Șa” first; Romanian puts Ș after S, so „So” comes first.
  it('sorts by name with the Romanian collation', () => {
    const result = controls(
      ['Șa', 'Zone', 'So'].map((title) => item(title)),
      { sort: 'name' },
    )
    expect(result.sort).toBe('name')
    expect(titles(result.visible)).toEqual(['So', 'Șa', 'Zone'])
  })

  it('filters by name without diacritics or case', () => {
    const result = controls([item('Șomaj în județe'), item('Sate'), item('ȘOMAJ 2024')], { q: 'somaj' })
    expect(result.query).toBe('somaj')
    expect(titles(result.matched).sort()).toEqual(['ȘOMAJ 2024', 'Șomaj în județe'])
  })

  it('shows 20 rows, or n from the address', () => {
    const many = Array.from({ length: 45 }, (_, index) => item(`Hartă ${index}`))
    expect(controls(many, {}).visible).toHaveLength(20)
    const grown = controls(many, { n: 40 })
    expect(grown.shown).toBe(40)
    expect(grown.visible).toHaveLength(40)
    expect(grown.matched).toHaveLength(45)
  })
})
