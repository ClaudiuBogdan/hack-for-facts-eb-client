import { SOURCES } from '../..'
import { describe, expect, it } from 'vitest'
import { index, places, territory } from './territory'
import { isCorrect, roundsFor } from './rounds'

describe('Play', () => {
  it('resolves every answer to a registered census source or client dataset', () => {
    for (const id of ['romania', 'judet-cluj', '57706', 'zona-54975']) {
      for (const replay of [0, 1]) {
        for (const round of roundsFor(territory(id), replay)) {
          const source = SOURCES.find((entry) => entry.id === round.sourceId)
          expect(source).toBeDefined()
          if (source?.original) expect(source.url).toMatch(new RegExp('^/ins/seturi/' + round.sourceId + '[?]'))
        }
      }
    }
  })

  it('uses the national census denominator and scores the estimate within three percentage points', () => {
    const [share, , estimate, domicile, homes] = roundsFor(territory('romania'), 0)
    expect(share.bars).toEqual([
      ['Comune', 9114713],
      ['Orașe și municipii', 9939102],
    ])
    expect(isCorrect(share, '48')).toBe(true)
    expect(isCorrect(estimate, '-8')).toBe(true)
    expect(isCorrect(estimate, '-2')).toBe(false)
    expect(isCorrect(domicile, 'A scăzut')).toBe(true)
    expect(isCorrect(homes, '10.177.161')).toBe(true)
  })
  it('uses the selected commune and keeps its neighbours out of the denominator', () => {
    const local = territory('57706')
    const [first, duel, estimate] = roundsFor(local, 0)
    expect(first.question).toBe('Câți oameni locuiau în Florești la recensământul din 2021?')
    expect(isCorrect(first, '52.735')).toBe(true)
    expect(duel.bars.every(([label]) => local.nearby?.some((r) => r.name === label))).toBe(true)
    expect(isCorrect(estimate, '131')).toBe(true)
    expect(isCorrect(roundsFor(local, 1)[4], '5.807')).toBe(true)
  })
  it('offers one unambiguous answer for every location and both endings', () => {
    const zones = places.filter((x) => x.metro.includes(x.id)).map((x) => 'zona-' + x.id)
    const ids = [...index.map((x) => x.id), ...zones]
    expect(new Set(ids).size).toBe(3181 + 42 + 100)
    const failures: string[] = []
    for (const id of ids) {
      const area = territory(id)
      if (area.country) failures.push(id)
      for (const replay of [0, 1]) {
        const rounds = roundsFor(area, replay)
        const valid =
          rounds.length === 5 &&
          rounds.every((r) => {
            const input = r.input
            if (input.kind === 'estimate')
              return input.min <= input.correct && input.max >= input.correct && isCorrect(r, String(Math.round(input.correct)))
            if (input.kind === 'duel' && r.bars.find(([name]) => name === input.correct)?.[1] !== Math.max(...r.bars.map(([, n]) => n)))
              return false
            return new Set(input.options).size === (input.kind === 'choice' ? 3 : 2) && input.options.filter((x) => isCorrect(r, x)).length === 1
          })
        if (!valid) failures.push(id)
      }
    }
    expect(failures).toEqual([])
  })
})
