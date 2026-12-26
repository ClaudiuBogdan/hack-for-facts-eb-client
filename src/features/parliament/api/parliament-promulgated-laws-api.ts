import { z } from 'zod'
import { GraphQLRequestError, graphqlQuery } from '@/lib/graphql/graphql-client'
import { isParliamentMockEnabled } from '../lib/mock-mode'
import { serverReadSignal } from './server-read-deadline'

/**
 * The laws promulgated between two days, both included. The server counts laws, not bills: two bills of one law are
 * one. `withoutDate` are the laws that could fall in the period and have no day of promulgation in our data; never
 * add two periods up.
 */
export const PARLIAMENT_PROMULGATED_LAWS_QUERY = /* GraphQL */ `
  query ParliamentPromulgatedLaws($from: Date!, $to: Date!) {
    parliamentPromulgatedLaws(from: $from, to: $to) {
      laws
      withoutDate
    }
  }
`

const responseSchema = z.object({
  parliamentPromulgatedLaws: z.object({ laws: z.number().int().nonnegative(), withoutDate: z.number().int().nonnegative() }).nullable(),
})

export interface ParliamentPromulgatedLaws {
  readonly laws: number
  readonly withoutDate: number
}

/** `SERVICE_UNAVAILABLE` is the API's answer where the days are not loaded: no figure, and never 0. */
const NOT_LOADED = 'SERVICE_UNAVAILABLE'

/** The count, or `null` where the API has no days to count by. Mock mode has none. */
export async function fetchParliamentPromulgatedLaws(period: { readonly from: string; readonly to: string }, signal: AbortSignal | undefined = serverReadSignal()): Promise<ParliamentPromulgatedLaws | null> {
  if (isParliamentMockEnabled()) return null
  try {
    const data = await graphqlQuery<unknown>(PARLIAMENT_PROMULGATED_LAWS_QUERY, { ...period }, { operationName: 'parliamentPromulgatedLaws', signal, expectedErrorCodes: [NOT_LOADED] })
    return responseSchema.parse(data).parliamentPromulgatedLaws
  } catch (error) {
    if (error instanceof GraphQLRequestError && error.graphQLErrors.some((entry) => entry.extensions?.code === NOT_LOADED)) return null
    throw error
  }
}
