import { describe, expect, it } from 'vitest'
import { codeTextState } from '../lib/legal-hub-codes'
import { legalActDetailById } from '../mocks/fixtures/legal-act-detail'
import { fetchHubCodesTextsMock } from './legal-hub-codes-api.mock'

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
})
