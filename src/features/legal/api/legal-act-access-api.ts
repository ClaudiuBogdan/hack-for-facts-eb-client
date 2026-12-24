import { graphqlQuery } from '@/lib/graphql/graphql-client'
import type { LegalActAccessRead } from '../seo/legal-act-access'
import { isSelectableVersion } from '../lib/legal-versions'
import { isLegalMockEnabled } from '../lib/mock-mode'

/** Fixtures only in the development server and the tests; production builds read the API. */
const FIXTURE_BUILD = import.meta.env.DEV || import.meta.env.MODE === 'test'

const ACT_ACCESS_QUERY = /* GraphQL */ `
  query LegalActAccess($actId: BigInt) {
    legalAct(actId: $actId) {
      indexing
      indexingReason
      canonical {
        subject
      }
      latestAvailableDocumentId
      documents {
        documentId
        versionKind
        readable
        subject
        render {
          renderStatus
        }
      }
    }
  }
`

const text = (value: unknown): string | null => (typeof value === 'string' ? value : null)

type ServedVersion = {
  readonly documentId?: unknown
  readonly versionKind?: unknown
  readonly readable?: unknown
  readonly subject?: unknown
  readonly render?: { readonly renderStatus?: unknown } | null
}

type ServedAct = {
  readonly indexing?: unknown
  readonly indexingReason?: unknown
  readonly canonical?: { readonly subject?: unknown } | null
  readonly latestAvailableDocumentId?: unknown
  readonly documents?: readonly ServedVersion[] | null
}

const canBeOpened = ({ versionKind, readable, render }: ServedVersion): boolean =>
  isSelectableVersion({
    versionKind: text(versionKind) ?? '',
    readable: typeof readable === 'boolean' ? readable : null,
    render: render ? { renderStatus: text(render.renderStatus) ?? '' } : null,
  })

/**
 * The subject of the version the page opens (`defaultReadingOf`), one source for the head and the share card:
 * 1. the canonical form's;
 * 2. where no form is canonical because the newest has no text, that of the version the server names in its place;
 * 3. where it names none (one undated version, `no_known_form`), that of the only version that can be opened.
 * Never another version's: with two that can be opened and none named, the act has no subject.
 */
function shownVersionSubject(act: ServedAct): string | null {
  if (act.canonical) return text(act.canonical.subject)
  const versions = act.documents ?? []
  const named = text(act.latestAvailableDocumentId)
  if (named !== null) return text(versions.find((version) => version.documentId === named)?.subject)
  const openable = versions.filter(canBeOpened)
  return openable.length === 1 ? text(openable[0]!.subject) : null
}

/**
 * The act's access signal (legislation-plan.md §12); null for an act the API does not have, and in mock mode. Fails when it
 * cannot be read: the GraphQL client throws on any error entry (the server nulls the field and says why).
 */
export async function readLegalActAccess(actId: string, signal?: AbortSignal): Promise<LegalActAccessRead | null> {
  if (FIXTURE_BUILD && isLegalMockEnabled()) return null
  const data = await graphqlQuery<{ legalAct?: ServedAct | null }>(
    ACT_ACCESS_QUERY,
    { actId },
    { operationName: 'legalActAccess', auth: 'none', signal },
  )
  const act = data.legalAct
  if (!act) return null
  return { indexing: text(act.indexing), indexingReason: text(act.indexingReason), subject: shownVersionSubject(act) }
}

/**
 * The signal for the page, read on its own beside the page's act read: a signal that cannot be read must never fail the
 * page. Any failure (an error entry, an API from before the fields, the network) is no signal (null), which
 * `legalActAccess` reads as closed.
 */
export async function fetchLegalActAccess(actId: string, signal?: AbortSignal): Promise<LegalActAccessRead | null> {
  return readLegalActAccess(actId, signal).catch(() => null)
}
