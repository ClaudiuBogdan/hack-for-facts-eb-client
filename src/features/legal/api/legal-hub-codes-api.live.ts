import { graphqlQuery } from '@/lib/graphql/graphql-client'
import { NOTICE_KINDS } from '../lib/act-notice-kinds'
import { HUB_CODES, type HubCodeForm, type NewerOnPortal, type ServedText } from '../lib/legal-hub-codes'
import { listedVersionDate } from '../lib/legal-versions'

/**
 * One aliased `legalAct(actId:)` per code, asking only what the text state needs: one request for the band's rows. The
 * notices say when the Portal lists newer versions (owner, 9 December 2026); the server reads them for every act
 * anyway, so they cost this query nothing (legislation-prod). `defaultBasis` and `latestAvailableDocumentId` name the
 * older form an act page shows when its latest form has no text (owner, 13 December 2026: "Link all 16"); they cost
 * nothing either (2.9 KB, as before, on the dev API that day). That form's date is in the act's version list only, read
 * apart for those acts alone (`hubCodesDatesQuery`).
 */
const FIELDS =
  'canonicalDocumentId newerNotAvailable canonical { versionDate } defaultBasis latestAvailableDocumentId notices { kind newestListedDate newerVersions }'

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
  // Only when the latest form has no text: the server sends the canonical's id here on a current act too.
  const latestReadable = raw.defaultBasis === 'latest_not_available' ? raw.latestAvailableDocumentId : null
  return {
    canonicalDocumentId,
    newerNotAvailable: newer,
    versionDate: typeof versionDate === 'string' && isCalendarDay(versionDate) ? versionDate : null,
    ...(newerOnPortal ? { newerOnPortal } : {}),
    ...(typeof latestReadable === 'string' && latestReadable !== '' ? { latestReadableDocumentId: latestReadable } : {}),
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

/** What the act page's date rule reads of a form (`listedVersionDate`), and the form's id. */
const DATE_FIELDS = 'documentId versionKind caveat versionDate portalLabelDate firstPublicationDate'

/**
 * The version lists of the acts whose page shows an older form, the only field that dates it (`LegalAct.documents`
 * takes no arguments). Asked for those acts alone: the seven on the dev API on 13 December 2026 came to 83 KB, 5 KB on
 * the wire, in about 0.15 s.
 */
export function hubCodesDatesQuery(count: number): string {
  const aliases = Array.from({ length: count }, (_, i) => i)
  return /* GraphQL */ `
  query LegislationHubCodesDates(${aliases.map((i) => `$a${i}: BigInt`).join(', ')}) {
${aliases.map((i) => `    a${i}: legalAct(actId: $a${i}) { documents { ${DATE_FIELDS} } }`).join('\n')}
  }
`
}

const text = (value: unknown): string | null => (typeof value === 'string' ? value : null)

/**
 * The named form's date in one act's version list, by the act page's own rule (`listedVersionDate`: a consolidation by
 * the Portal's date, else the form's own, else its first publication's), so the band and the page name it alike. Null
 * when the form is not listed or the date is not a calendar day.
 */
export function formDateOf(value: unknown, documentId: string): string | null {
  const documents = rec(value)?.documents
  if (!Array.isArray(documents)) return null
  const doc = documents.map(rec).find((item) => item?.documentId === documentId)
  if (!doc) return null
  const date = listedVersionDate({
    versionKind: text(doc.versionKind) ?? '',
    caveat: text(doc.caveat),
    // Its type names the Portal's label; the rule reads only the label's date, so the label is not asked.
    portalLabelRaw: null,
    portalLabelDate: text(doc.portalLabelDate),
    versionDate: text(doc.versionDate),
    firstPublicationDate: text(doc.firstPublicationDate),
  })
  return date !== null && isCalendarDay(date) ? date : null
}

/** The date of each older form, by act id. */
export async function fetchHubCodesFormDatesLive(forms: readonly HubCodeForm[], signal?: AbortSignal): Promise<ReadonlyMap<string, string | null>> {
  if (forms.length === 0) return new Map()
  const variables = Object.fromEntries(forms.map((form, i) => [`a${i}`, form.actId]))
  const data = await graphqlQuery<Raw>(hubCodesDatesQuery(forms.length), variables, { operationName: 'legislationHubCodesDates', auth: 'none', signal })
  return new Map(forms.map((form, i) => [form.actId, formDateOf(data[`a${i}`], form.documentId)]))
}
