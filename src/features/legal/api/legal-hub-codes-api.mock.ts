import type { ServedText } from '../lib/legal-hub-codes'

/**
 * The codes' text state as the dev API served it on 29 November 2026 (legislation-prod's read at 11:37Z), for the
 * development server and the tests: ten with a current text, six without.
 */
const SERVED: Readonly<Record<string, ServedText>> = {
  '185829': { canonicalDocumentId: null, newerNotAvailable: 1, versionDate: null },
  '33629': { canonicalDocumentId: null, newerNotAvailable: 0, versionDate: null },
  '6753': { canonicalDocumentId: null, newerNotAvailable: 71, versionDate: null },
  '66150': { canonicalDocumentId: 'f238982', newerNotAvailable: 0, versionDate: '2026-05-08' },
  '32323': { canonicalDocumentId: null, newerNotAvailable: 70, versionDate: null },
  '99147': { canonicalDocumentId: 'f247059', newerNotAvailable: 0, versionDate: '2026-03-30' },
  '25405': { canonicalDocumentId: null, newerNotAvailable: 39, versionDate: null },
  '25377': { canonicalDocumentId: 'f227973', newerNotAvailable: 0, versionDate: '2026-05-24' },
  '65111': { canonicalDocumentId: 'f238545', newerNotAvailable: 0, versionDate: '2026-05-08' },
  '207198': { canonicalDocumentId: 'f265364', newerNotAvailable: 0, versionDate: '2025-12-18' },
  '157642': { canonicalDocumentId: 'f256290', newerNotAvailable: 0, versionDate: '2025-12-24' },
  '56661': { canonicalDocumentId: 'f236216', newerNotAvailable: 0, versionDate: '2025-12-18' },
  '179881': { canonicalDocumentId: null, newerNotAvailable: 83, versionDate: null },
  '140146': { canonicalDocumentId: 'f254406', newerNotAvailable: 0, versionDate: '2026-04-20' },
  '140148': { canonicalDocumentId: 'f254421', newerNotAvailable: 0, versionDate: '2026-04-20' },
  '195373': { canonicalDocumentId: 'f262669', newerNotAvailable: 0, versionDate: '2025-07-10' },
}

export async function fetchHubCodesTextsMock(): Promise<ReadonlyMap<string, ServedText | null>> {
  return new Map(Object.entries(SERVED))
}
