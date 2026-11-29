import { HUB_CODES, type ServedText } from '../lib/legal-hub-codes'
import { legalActDetailById } from '../mocks/fixtures/legal-act-detail'

/**
 * The codes' text state in mock mode, read from the act-detail fixtures themselves, so a linked row always leads to an
 * act page the mock serves, with the date that page shows (Codex, round 1). A code without a fixture has no text here.
 */
export async function fetchHubCodesTextsMock(): Promise<ReadonlyMap<string, ServedText | null>> {
  return new Map(
    HUB_CODES.map((code) => {
      const act = legalActDetailById(code.actId)
      const served: ServedText = {
        canonicalDocumentId: act?.canonical?.documentId ?? null,
        newerNotAvailable: act?.newerNotAvailable ?? 0,
        versionDate: act?.canonical?.versionDate ?? null,
      }
      return [code.actId, served]
    }),
  )
}
