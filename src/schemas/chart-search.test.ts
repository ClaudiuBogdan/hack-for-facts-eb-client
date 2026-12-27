import { describe, expect, it } from 'vitest'
import source from './chart-search.ts?raw'

describe('chart-search', () => {
  // The router checks chart addresses, so every page downloads these schemas. Nothing reads a description from them:
  // as calls they were 9.5 KB of each page's scripts. What a field means stands in a comment above it.
  it('sends browsers no descriptions of its fields', () => {
    expect(source).not.toContain('.describe(')
  })
})
