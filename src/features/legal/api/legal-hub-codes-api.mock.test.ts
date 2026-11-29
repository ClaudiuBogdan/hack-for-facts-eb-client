import { describe, expect, it } from 'vitest'
import { codeTextState } from '../lib/legal-hub-codes'
import { legalActDetailById } from '../mocks/fixtures/legal-act-detail'
import { fetchHubCodesTextsMock } from './legal-hub-codes-api.mock'

describe('the codes mock', () => {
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
