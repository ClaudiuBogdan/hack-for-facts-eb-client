/**
 * The Stenograme list's speaker across legislatures (9 Dec 2026). The members directory covers the latest legislature
 * only, so the speaker is found as a PERSON: `parliamentResolveFilter(dim: person)` has no legislature bound, and
 * `parliamentPerson` names every mandate the person held. The lists then read `mandateKey in [those mandates]`.
 *
 * Own operation names, so no other page's mocked answers are touched.
 */
import { z } from 'zod'

export const STENOGRAME_SPEAKER_SEARCH_QUERY = /* GraphQL */ `
  query StenogrameSpeakerSearch($q: String!) {
    parliamentResolveFilter(dim: person, q: $q) {
      value
      label
    }
  }
`

export const stenogrameSpeakerSearchResponseSchema = z.object({
  parliamentResolveFilter: z.array(z.object({ value: z.string(), label: z.string() })),
})

const PERSON_FIELDS = /* GraphQL */ `
  personId
  canonicalName
  mandates {
    mandateKey
    chamber
    legislature
  }
`

export const rawStenogramePersonSchema = z.object({
  personId: z.string(),
  canonicalName: z.string(),
  mandates: z.array(z.object({ mandateKey: z.string(), chamber: z.string().nullable(), legislature: z.string().nullable() })),
})
export type RawStenogramePerson = z.infer<typeof rawStenogramePersonSchema>

export const STENOGRAME_PERSON_QUERY = /* GraphQL */ `
  query StenogramePerson($personId: ID!) {
    parliamentPerson(personId: $personId) {
      ${PERSON_FIELDS}
    }
  }
`

export const stenogramePersonResponseSchema = z.object({
  parliamentPerson: rawStenogramePersonSchema.nullable(),
})

/**
 * The mandates of the people a search found, in one request (one alias per person, at most the eight shown), so two
 * people printed with one name ("Iliescu Ion" is two) can be told apart by their chambers and legislatures.
 */
export function stenogrameSpeakerMandatesQuery(count: number): string {
  const variables = Array.from({ length: count }, (_, index) => `$p${String(index)}: ID!`).join(', ')
  const fields = Array.from({ length: count }, (_, index) => `p${String(index)}: parliamentPerson(personId: $p${String(index)}) { ${PERSON_FIELDS} }`).join('\n')
  return /* GraphQL */ `
  query StenogrameSpeakerMandates(${variables}) {
    ${fields}
  }
`
}

export const stenogrameSpeakerMandatesResponseSchema = z.record(z.string(), rawStenogramePersonSchema.nullable())
