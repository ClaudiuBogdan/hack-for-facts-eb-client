import type { HubCodeForm, ServedText } from '../lib/legal-hub-codes'
import { isLegalMockEnabled } from '../lib/mock-mode'
import { fetchHubCodesFormDatesLive, fetchHubCodesTextsLive } from './legal-hub-codes-api.live'

/** The fixture only in the development server and the tests (the same guard as the change feed's). */
const FIXTURE_BUILD = import.meta.env.DEV || import.meta.env.MODE === 'test'

/** Mock/live dispatcher for the hub's codes band: the served text of each code, by act id. */
export async function fetchHubCodesTexts(signal?: AbortSignal): Promise<ReadonlyMap<string, ServedText | null>> {
  if (FIXTURE_BUILD && isLegalMockEnabled()) return (await import('./legal-hub-codes-api.mock')).fetchHubCodesTextsMock()
  return fetchHubCodesTextsLive(signal)
}

/** Mock/live dispatcher for the dates of the older forms some codes' pages show, by act id. */
export async function fetchHubCodesFormDates(forms: readonly HubCodeForm[], signal?: AbortSignal): Promise<ReadonlyMap<string, string | null>> {
  if (FIXTURE_BUILD && isLegalMockEnabled()) return (await import('./legal-hub-codes-api.mock')).fetchHubCodesFormDatesMock(forms)
  return fetchHubCodesFormDatesLive(forms, signal)
}
