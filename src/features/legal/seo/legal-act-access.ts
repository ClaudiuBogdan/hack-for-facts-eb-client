/**
 * The server's per-act signal, as the page reads it (legislation-plan.md §12).
 *
 * - `indexing` (OPEN | CLOSED) and `indexingReason` come from one server function (legislation-prod cc3fe14e, 4 Dec
 *   2026). `subject` is the masthead subject the server serves only for OPEN acts, with its own guards (a run of 11+
 *   digits, a given name next to a name word); the client never derives one from the text it renders.
 * - The owner's scope (4 Dec 2026, "Only person-marked (0.2%)"), accepted by personal-data under G6: only a person
 *   marker closes an act to indexing; individual acts and court decisions stay indexed as before.
 * - personal-data's conditions: a failed read (null), a missing reason, or a reason this build does not know fails
 *   closed (noindex); `INDEXED_REASONS` is pinned by a test, so a new server value fails it until it is reviewed.
 */
export type LegalActAccessRead = {
  readonly indexing: string | null
  readonly indexingReason: string | null
  readonly subject: string | null
}

export type LegalActAccess = {
  /** The page may be indexed (with its canonical, JSON-LD, share card and social tags). */
  readonly indexable: boolean
  /** An OPEN act: its subject may appear in the head and the card. */
  readonly open: boolean
  readonly subject: string | null
}

/** The reasons that keep an act indexed. PERSON_MARKER, null and any other value do not. */
export const INDEXED_REASONS: ReadonlySet<string> = new Set(['OPEN', 'INDIVIDUAL', 'COURT', 'WEAK', 'UNPLACED', 'OTHER_GROUP', 'NOT_PLACED', 'LEGACY_SOURCE'])

const CLOSED: LegalActAccess = { indexable: false, open: false, subject: null }

export function legalActAccess(read: LegalActAccessRead | null): LegalActAccess {
  if (read === null || read.indexingReason === null || !INDEXED_REASONS.has(read.indexingReason)) return CLOSED
  // OPEN is one fact told twice: both fields must say it, or the act is not open.
  const open = read.indexing === 'OPEN' && read.indexingReason === 'OPEN'
  if (read.indexingReason === 'OPEN' && !open) return CLOSED
  const subject = open && read.subject !== null && read.subject.trim() !== '' && !/\p{Nd}{11}/u.test(read.subject) ? read.subject.trim() : null
  return { indexable: true, open, subject }
}
