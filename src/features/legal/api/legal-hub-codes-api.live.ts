import { graphqlQuery } from '@/lib/graphql/graphql-client'
import { HUB_CODES, type ServedText } from '../lib/legal-hub-codes'

/** One aliased `legalAct(actId:)` per code, asking only what the text state needs: one request for the band. */
const FIELDS = 'canonicalDocumentId newerNotAvailable canonical { versionDate }'

export const HUB_CODES_QUERY = /* GraphQL */ `
  query LegislationHubCodes(${HUB_CODES.map((_, i) => `$a${i}: BigInt`).join(', ')}) {
${HUB_CODES.map((_, i) => `    a${i}: legalAct(actId: $a${i}) { ${FIELDS} }`).join('\n')}
  }
`

type Raw = Record<string, unknown>

const rec = (value: unknown): Raw | null => (value && typeof value === 'object' ? (value as Raw) : null)

/** One act's answer in the text state's terms; null when the act did not come back or its count is unreadable. */
export function servedTextOf(value: unknown): ServedText | null {
  const raw = rec(value)
  if (raw === null) return null
  const newer = raw.newerNotAvailable
  if (typeof newer !== 'number' || !Number.isFinite(newer)) return null
  const canonicalDocumentId = typeof raw.canonicalDocumentId === 'string' && raw.canonicalDocumentId !== '' ? raw.canonicalDocumentId : null
  const versionDate = rec(raw.canonical)?.versionDate
  return {
    canonicalDocumentId,
    newerNotAvailable: newer,
    versionDate: typeof versionDate === 'string' && /^\d{4}-\d{2}-\d{2}$/u.test(versionDate) ? versionDate : null,
  }
}

/** The served text of each code, by act id. */
export async function fetchHubCodesTextsLive(signal?: AbortSignal): Promise<ReadonlyMap<string, ServedText | null>> {
  const variables = Object.fromEntries(HUB_CODES.map((code, i) => [`a${i}`, code.actId]))
  const data = await graphqlQuery<Raw>(HUB_CODES_QUERY, variables, { operationName: 'legislationHubCodes', auth: 'none', signal })
  return new Map(HUB_CODES.map((code, i) => [code.actId, servedTextOf(data[`a${i}`])]))
}
