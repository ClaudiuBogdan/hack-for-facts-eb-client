import { describe, expect, it } from 'vitest'
import { codeTextState } from '../lib/legal-hub-codes'
import { legalActDetailById } from '../mocks/fixtures/legal-act-detail'
import { fetchHubCodesFormDatesMock, fetchHubCodesTextsMock } from './legal-hub-codes-api.mock'

describe('the codes mock', () => {
  it('claims nothing for a code the mock does not serve, nor for a fixture without a count (Codex, round 2)', async () => {
    const texts = await fetchHubCodesTextsMock()
    expect(texts.get('185829')).toBeNull()
    // The fiscal code's fixture is a legacy act: its count is null, so the band neither links nor dates it.
    expect(texts.get('66150')).toBeNull()
  })

  it('dates only codes the act-detail mock serves, with the date their page shows (Codex, round 1)', async () => {
    const texts = await fetchHubCodesTextsMock()
    for (const [actId, served] of texts) {
      const state = codeTextState(served)
      if (state.kind !== 'dated') continue
      const act = legalActDetailById(actId)
      expect(act).not.toBeNull()
      expect(state.date).toBe(act?.canonical?.versionDate)
    }
  })

  it("dates a form from the act-detail fixture's own version list, and nothing it does not hold", async () => {
    const dates = await fetchHubCodesFormDatesMock([
      { actId: '66150', documentId: '171282' },
      { actId: '185829', documentId: 'f59395' },
    ])
    expect(dates.get('66150')).toBe('2015-09-10')
    // The mock holds no such act, nor such a form of one it holds.
    expect(dates.get('185829')).toBeNull()
    expect((await fetchHubCodesFormDatesMock([{ actId: '66150', documentId: 'f1' }])).get('66150')).toBeNull()
  })
})
