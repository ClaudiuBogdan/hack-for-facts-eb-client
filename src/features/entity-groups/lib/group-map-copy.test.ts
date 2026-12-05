import { describe, expect, it } from 'vitest'

import { CHALLENGE_ENTITY_MAP_PREVIEW_KEYS } from '@/features/challenges/components/analysis/challenge-entity-map-preview-keys'
import { getChallengeEntityMapPreviewDefinition } from '@/features/challenges/components/analysis/challenge-entity-public-maps'
import { localizedMapName, localizeMapState } from './group-map-copy'

describe('localizeMapState', () => {
  it('puts the expenses map in English: name, series labels, population unit and colour classes', () => {
    const state = localizeMapState('expenses', getChallengeEntityMapPreviewDefinition('expenses').mapState, 'en')
    expect(state.mapName).toBe('Expenses by UAT')
    const labels = state.series.map((series) => series.label)
    expect(labels).toContain('Expenses')
    expect(labels).not.toContain('Cheltuieli')
    expect(labels).not.toContain('Populație')
    for (const preset of state.binsPresets) {
      expect(preset.config.title).toBe('Expenses by UAT')
      expect(preset.config.noData.label).not.toBe('Fără date')
    }
  })

  // The colour classes' own label becomes the map's title in every language, as on the entity page.
  it.each(CHALLENGE_ENTITY_MAP_PREVIEW_KEYS)('leaves the %s map’s name, series and colour classes as they are in Romanian', (key) => {
    const definition = getChallengeEntityMapPreviewDefinition(key).mapState
    const state = localizeMapState(key, definition, 'ro')
    expect(state.mapName).toBe(definition.mapName)
    expect(state.series).toEqual(definition.series)
    expect(state.binsPresets.map((preset) => preset.config)).toEqual(definition.binsPresets.map((preset) => preset.config))
  })
})

describe('localizedMapName', () => {
  it('names the map with the period, in the page’s language', () => {
    expect(localizedMapName('expenses', 'ro', '2025')).toBe('Cheltuieli UAT (2025)')
    expect(localizedMapName('income', 'en', '2025')).toBe('Revenue by UAT (2025)')
  })
})
