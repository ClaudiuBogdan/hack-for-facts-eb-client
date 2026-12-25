import { z } from 'zod'
import { graphqlQuery } from '@/lib/graphql/graphql-client'
import type { ParliamentChamber } from '@/schemas/parliament'
import { isParliamentMockEnabled } from '../lib/mock-mode'
import type { TranscriptReach } from '../lib/transcript-gap'
import { serverReadSignal } from './server-read-deadline'

/**
 * How far each chamber's transcripts and votes go, in one read: the newest sitting with a transcript, the newest vote,
 * and the newest vote whose transcript is due (`$due`). Six rows by index, about 0.1 s.
 */
const TRANSCRIPT_REACH_QUERY = /* GraphQL */ `
  query ParliamentTranscriptReach($due: Date!) {
    cameraSitting: parliamentStenogramSessions(first: 1, filter: { chamber: { eq: "camera_deputatilor" } }) { edges { node { sessionDate } } }
    cameraVote: parliamentVotes(first: 1, sort: voteDate, dir: DESC, filter: { chamber: { eq: "camera_deputatilor" } }) { edges { node { voteDate } } }
    cameraDueVote: parliamentVotes(first: 1, sort: voteDate, dir: DESC, filter: { chamber: { eq: "camera_deputatilor" }, voteDate: { lte: $due } }) { edges { node { voteDate } } }
    senatSitting: parliamentStenogramSessions(first: 1, filter: { chamber: { eq: "senat" } }) { edges { node { sessionDate } } }
    senatVote: parliamentVotes(first: 1, sort: voteDate, dir: DESC, filter: { chamber: { eq: "senat" } }) { edges { node { voteDate } } }
    senatDueVote: parliamentVotes(first: 1, sort: voteDate, dir: DESC, filter: { chamber: { eq: "senat" }, voteDate: { lte: $due } }) { edges { node { voteDate } } }
  }
`

const sittingSchema = z.object({ edges: z.array(z.object({ node: z.object({ sessionDate: z.string().nullable() }) })) }).nullable()
const voteSchema = z.object({ edges: z.array(z.object({ node: z.object({ voteDate: z.string().nullable() }) })) }).nullable()
const responseSchema = z.object({
  cameraSitting: sittingSchema,
  cameraVote: voteSchema,
  cameraDueVote: voteSchema,
  senatSitting: sittingSchema,
  senatVote: voteSchema,
  senatDueVote: voteSchema,
})

const sittingDay = (rows: z.infer<typeof sittingSchema>) => rows?.edges[0]?.node.sessionDate?.slice(0, 10)
const voteDay = (rows: z.infer<typeof voteSchema>) => rows?.edges[0]?.node.voteDate?.slice(0, 10)

/** Nothing in mock mode: the fixtures' transcripts and votes say nothing about a gap. */
export async function fetchTranscriptReach(due: string): Promise<Readonly<Record<ParliamentChamber, TranscriptReach>> | null> {
  if (isParliamentMockEnabled()) return null
  const data = responseSchema.parse(await graphqlQuery<unknown>(TRANSCRIPT_REACH_QUERY, { due }, { operationName: 'ParliamentTranscriptReach', signal: serverReadSignal() }))
  return {
    camera: { lastSitting: sittingDay(data.cameraSitting), lastVote: voteDay(data.cameraVote), lastDueVote: voteDay(data.cameraDueVote) },
    senat: { lastSitting: sittingDay(data.senatSitting), lastVote: voteDay(data.senatVote), lastDueVote: voteDay(data.senatDueVote) },
  }
}
