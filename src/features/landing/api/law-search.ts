import { entityHref } from '@/features/entity-search/lib/entity-search-routing'
import { graphqlQuery } from '@/lib/graphql/graphql-client'
import type { EntitySearchHit } from '@/schemas/entity-search'

/**
 * The laws' own search, asked by the site's search field beside its own (owner, 25 December 2026). It knows a law by
 * what it is about („legea achizitiilor publice"), where the field's own index holds an act's formal name. Acts only,
 * those in force, as the legislation search shows them by default.
 */
const SEARCH_FIELD_LAWS_QUERY = /* GraphQL */ `
  query SearchFieldLaws($q: String!, $limit: Int!) {
    legalSearch(q: $q, channel: docs, includeHistorical: false, limit: $limit) {
      acts {
        act {
          actId
          displayCitation
          status
          everydayName
          canonical {
            den
            title
          }
        }
      }
    }
  }
`

/** The acts the field shows in their own group. */
export const LAW_ROWS = 5
/** Asked for: the group's rows and room for acts the field's own rows already show. */
const LAW_CANDIDATES = 8
/**
 * How long the field waits for the laws. Measured on production, 25 December 2026: median 0.21 s, slowest of 100
 * searches 0.8 s. A later answer is given up: the field shows its own rows alone.
 */
const LAWS_WAIT_MS = 2000

type RawLaw = {
  readonly actId: string | number
  readonly displayCitation: string
  readonly status: string | null
  /** The name people call the law by („Codul rutier"), for the few laws that have one. */
  readonly everydayName: string | null
  readonly canonical: { readonly den: string | null; readonly title: string | null } | null
}

/**
 * An act as a row of the field. Titled by its everyday name where it has one, else by the Portal's name, with its
 * citation as the identifier, like the field's own act rows; else by its citation. The citation of an act with no number
 * of its own („Doc nr. 47355") is the Portal's document number, which says nothing to a reader: not shown beside a name.
 * The status is written where those rows carry it, at the end of the subtitle (`legalStatusOfHit`), in the same words
 * („in-vigoare").
 */
export function lawRow(act: RawLaw): EntitySearchHit {
  const actId = String(act.actId)
  const name = act.everydayName?.trim() || act.canonical?.den?.trim() || act.canonical?.title?.trim() || null
  const status = act.status?.toLowerCase().replace(/_/g, '-') ?? null
  return {
    id: `law:${actId}`,
    docType: 'legal_act',
    title: name ?? act.displayCitation,
    subtitle: status ? `${act.displayCitation}, ${status}` : act.displayCitation,
    snippet: null,
    countyName: null,
    roles: [],
    isActive: null,
    identifiers: name && !act.displayCitation.startsWith('Doc nr.') ? [act.displayCitation] : [],
    docId: actId,
    docKey: actId,
    url: null,
    score: null,
    href: entityHref({ docType: 'legal_act', cuis: [], docId: actId, docKey: actId, url: null })?.href ?? '',
    isExternal: false,
  }
}

const COMPANY_FORM_BEFORE = /^(?:S\.\s?C\.\s*|S\s?C\.?\s+)/iu
const COMPANY_FORM_AFTER = /[\s,]+(?:S\.?\s?R\.?\s?L\.?(?:-D\.?)?|S\.?\s?A\.?)$/iu

/**
 * The words to ask the laws for: without a company's legal form, which the laws' search matches on its own („SC Dedeman
 * SRL" found every act that says „SRL"). The rules are the server's (`second-try.ts`). Empty: only a form was typed.
 */
export function lawSearchText(text: string): string {
  return ` ${text.trim().replace(COMPANY_FORM_BEFORE, '')}`.replace(COMPANY_FORM_AFTER, '').trim()
}

/** The first acts the laws' search finds for the words, as rows. Fails when it is down or late; the caller shows no group then. */
export async function searchLawsLive(q: string, signal: AbortSignal): Promise<readonly EntitySearchHit[]> {
  const data = await graphqlQuery<{ legalSearch: { acts: readonly { readonly act: RawLaw }[] } }>(
    SEARCH_FIELD_LAWS_QUERY,
    { q, limit: LAW_CANDIDATES },
    { operationName: 'searchFieldLaws', auth: 'none', signal: AbortSignal.any([signal, AbortSignal.timeout(LAWS_WAIT_MS)]) },
  )
  return data.legalSearch.acts.map((hit) => lawRow(hit.act))
}
