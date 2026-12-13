import { HUB_CODES, type HubCodeForm, type ServedText } from '../lib/legal-hub-codes'
import { listedVersionDate } from '../lib/legal-versions'
import { legalActDetailById } from '../mocks/fixtures/legal-act-detail'

/**
 * The codes' text state in mock mode, read from the act-detail fixtures themselves (Codex, rounds 1 and 2): a code the
 * mock does not serve, or a fixture without a count (the legacy fiscal code), comes back as absent, so the band neither
 * links it nor claims anything about its text.
 */
export async function fetchHubCodesTextsMock(): Promise<ReadonlyMap<string, ServedText | null>> {
  return new Map(
    HUB_CODES.map((code): [string, ServedText | null] => {
      const act = legalActDetailById(code.actId)
      if (act === null || act.newerNotAvailable === null) return [code.actId, null]
      const latestReadable = act.defaultBasis === 'latest_not_available' ? act.latestAvailableDocumentId : null
      return [
        code.actId,
        {
          canonicalDocumentId: act.canonical?.documentId ?? null,
          newerNotAvailable: act.newerNotAvailable,
          versionDate: act.canonical?.versionDate ?? null,
          ...(latestReadable ? { latestReadableDocumentId: latestReadable } : {}),
        },
      ]
    }),
  )
}

/**
 * The older forms' dates in mock mode, from the same fixtures' version lists by the act page's rule: null for a form
 * they do not hold.
 */
export async function fetchHubCodesFormDatesMock(forms: readonly HubCodeForm[]): Promise<ReadonlyMap<string, string | null>> {
  return new Map(
    forms.map((form): [string, string | null] => {
      const doc = legalActDetailById(form.actId)?.documents.find((item) => item.documentId === form.documentId)
      return [form.actId, doc ? listedVersionDate(doc) : null]
    }),
  )
}
