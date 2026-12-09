import { graphqlQuery } from '@/lib/graphql/graphql-client'
import { NOTICE_KINDS } from '../lib/act-notice-kinds'
import { HUB_CODES, type NewerOnPortal, type ServedText } from '../lib/legal-hub-codes'

/**
 * One aliased `legalAct(actId:)` per code, asking only what the text state needs: one request for the band. The
 * notices say when the Portal lists newer versions (owner, 9 December 2026); the server reads them for every act
 * anyway, so they cost this query nothing (legislation-prod).
 */
const FIELDS = 'canonicalDocumentId newerNotAvailable canonical { versionDate } notices { kind newestListedDate newerVersions }'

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
  if (typeof newer !== 'number' || !Number.isInteger(newer) || newer < 0) return null
  const canonicalDocumentId = typeof raw.canonicalDocumentId === 'string' && raw.canonicalDocumentId !== '' ? raw.canonicalDocumentId : null
  const versionDate = rec(raw.canonical)?.versionDate
  const newerOnPortal = newerOnPortalOf(raw.notices)
  return {
    canonicalDocumentId,
    newerNotAvailable: newer,
    versionDate: typeof versionDate === 'string' && isCalendarDay(versionDate) ? versionDate : null,
    ...(newerOnPortal ? { newerOnPortal } : {}),
  }
}

/**
 * The first notice that the Portal lists a version newer than the newest served here, as the act page takes it, its
 * date kept only when it is a calendar day. Null for no such notice, and for a list or an entry the band cannot read,
 * which never fails the act's row.
 */
function newerOnPortalOf(value: unknown): NewerOnPortal | null {
  if (!Array.isArray(value)) return null
  const notice = value.map(rec).find((item) => item?.kind === NOTICE_KINDS.newerVersionNotServed)
  if (!notice) return null
  const date = notice.newestListedDate
  return { date: typeof date === 'string' && isCalendarDay(date) ? date : null }
}

/** A YYYY-MM-DD day the calendar has: 2026-02-31 is refused, not rolled into March (Codex, round 1). */
function isCalendarDay(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/u.test(value)) return false
  const parsed = new Date(`${value}T00:00:00Z`)
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value
}

/** The served text of each code, by act id. */
export async function fetchHubCodesTextsLive(signal?: AbortSignal): Promise<ReadonlyMap<string, ServedText | null>> {
  const variables = Object.fromEntries(HUB_CODES.map((code, i) => [`a${i}`, code.actId]))
  const data = await graphqlQuery<Raw>(HUB_CODES_QUERY, variables, { operationName: 'legislationHubCodes', auth: 'none', signal })
  return new Map(HUB_CODES.map((code, i) => [code.actId, servedTextOf(data[`a${i}`])]))
}
