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

/** „Legea nr. 287/2009" and nothing else, in brackets or not: some acts are served with their own citation as the subject. */
const BARE_CITATION = /^\(? ?(?:Legea?|OUG|OG|HG|Ordonanța(?: de urgență)?(?: a Guvernului)?|Hotărârea(?: Guvernului| Parlamentului)?|Ordinul|Decretul|Decizia) nr\. ?[\d./]+ ?\)?$/u
/** The Portal's footnote mark at the end of a title: „Codul muncii*)", „… drumurile publice**)"; a bracket it closes stays closed. */
function withoutFootnoteMark(line: string): string {
  const bare = line.replace(/ ?\*+ ?\)?$/u, '')
  return bare !== line && bare.lastIndexOf('(') > bare.lastIndexOf(')') ? `${bare})` : bare
}

/** The served subject as it is shown: on one line, without invisible characters or the footnote mark, null when it says nothing. */
function shownSubject(served: string | null): string | null {
  const line = withoutFootnoteMark((served ?? '').replace(/\p{Cf}/gu, '').replace(/[ \t\r\n]+/gu, ' ').trim())
  return line === '' || BARE_CITATION.test(line) || /\p{Nd}{11}/u.test(line) ? null : line
}

/**
 * The signal as the page publishes it. The two fields come from one server function and must agree: OPEN with OPEN, or
 * CLOSED with a category reason; anything else (a null or unknown `indexing`, a pair that disagrees) fails closed
 * (review round 1). The subject is read without invisible format characters, so a digit run split by one is still
 * caught by the 11-digit guard, and on one line, so every place that shows it shows the same text.
 */
export function legalActAccess(read: LegalActAccessRead | null): LegalActAccess {
  if (read === null || read.indexingReason === null || !INDEXED_REASONS.has(read.indexingReason)) return CLOSED
  const open = read.indexing === 'OPEN' && read.indexingReason === 'OPEN'
  const categoryClosed = read.indexing === 'CLOSED' && read.indexingReason !== 'OPEN'
  if (!open && !categoryClosed) return CLOSED
  return { indexable: true, open, subject: open ? shownSubject(read.subject) : null }
}

/** `promise`'s value if it settles within `ms`, else null; null on a failure too: never rejects. */
export function withinMs<T>(promise: Promise<T>, ms: number): Promise<T | null> {
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(null), ms)
    promise.then(
      (value) => {
        clearTimeout(timer)
        resolve(value)
      },
      () => {
        clearTimeout(timer)
        resolve(null)
      },
    )
  })
}
