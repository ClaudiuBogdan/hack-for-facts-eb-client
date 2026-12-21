import { expect, it } from 'vitest'
import { captions } from './captions'
import { caveatKeys, caveatOf } from './caveats'

it('finds every visible caveat, word for word, in its chart note', () => {
  expect(caveatKeys).toHaveLength(8)
  for (const key of caveatKeys) {
    const sentence = caveatOf(key)
    expect(sentence, key).toBeTruthy()
    expect(captions[key].note, key).toContain(sentence)
  }
})

it('shows no caveat for a chart without one', () => {
  expect(caveatOf('metro')).toBeNull()
})
