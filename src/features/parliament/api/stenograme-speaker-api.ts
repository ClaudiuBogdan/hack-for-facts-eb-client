/**
 * Live reads for the Stenograme list's speaker across legislatures (see `graphql/stenograme-speaker-queries.ts`).
 * No mock twin: mock mode has no persons, and these reads only start from the filter sheet or a `persoana` address.
 */
import { graphqlQuery } from '@/lib/graphql/graphql-client'
import {
  STENOGRAME_PERSON_QUERY,
  STENOGRAME_SPEAKER_SEARCH_QUERY,
  stenogramePersonResponseSchema,
  stenogrameSpeakerMandatesQuery,
  stenogrameSpeakerMandatesResponseSchema,
  stenogrameSpeakerSearchResponseSchema,
  type RawStenogramePerson,
} from './graphql/stenograme-speaker-queries'

/** One mandate of a person: what the lists filter by, and what tells two namesakes apart. */
export type StenogrameMandate = {
  readonly mandateKey: string
  readonly chamber: string | undefined
  readonly legislature: string | undefined
}

export type StenogramePerson = {
  readonly personId: string
  /** As the registry prints it („Ponta Victor-Viorel"). */
  readonly name: string
  readonly mandates: readonly StenogrameMandate[]
}

/** Matches shown for a typed name: the directory's eight, as today. */
export const STENOGRAME_SPEAKER_MATCHES = 8

function toPerson(raw: RawStenogramePerson): StenogramePerson {
  return {
    personId: raw.personId,
    name: raw.canonicalName.trim(),
    mandates: raw.mandates.map((mandate) => ({
      mandateKey: mandate.mandateKey,
      chamber: mandate.chamber ?? undefined,
      legislature: mandate.legislature ?? undefined,
    })),
  }
}

/** One person and every mandate they held; `null` for an id the API does not know. */
export async function fetchStenogramePerson(personId: string): Promise<StenogramePerson | null> {
  const data = await graphqlQuery<unknown>(STENOGRAME_PERSON_QUERY, { personId }, { operationName: 'StenogramePerson' })
  const parsed = stenogramePersonResponseSchema.parse(data)
  return parsed.parliamentPerson ? toPerson(parsed.parliamentPerson) : null
}

/**
 * The people a typed name finds, across every legislature, each with their mandates: two reads, the search and then
 * the found people's mandates in one request. A person the second read does not return is left out.
 */
export async function searchStenogrameSpeakers(q: string): Promise<readonly StenogramePerson[]> {
  const found = stenogrameSpeakerSearchResponseSchema.parse(await graphqlQuery<unknown>(STENOGRAME_SPEAKER_SEARCH_QUERY, { q }, { operationName: 'StenogrameSpeakerSearch' }))
  const ids = [...new Set(found.parliamentResolveFilter.map((hit) => hit.value))].slice(0, STENOGRAME_SPEAKER_MATCHES)
  if (ids.length === 0) return []
  const variables = Object.fromEntries(ids.map((id, index) => [`p${String(index)}`, id]))
  const people = stenogrameSpeakerMandatesResponseSchema.parse(
    await graphqlQuery<unknown>(stenogrameSpeakerMandatesQuery(ids.length), variables, { operationName: 'StenogrameSpeakerMandates' }),
  )
  return ids.flatMap((_, index) => {
    const raw = people[`p${String(index)}`]
    return raw ? [toPerson(raw)] : []
  })
}
