import { z } from 'zod'
import { ELECTION_COMPETITOR_KINDS } from './elections-catalog'

const index = z.number().int().nonnegative()
const count = z.string().regex(/^\d+$/u)
const counts = count.nullable().array()
const percentages = z.string().regex(/^-?\d+(?:\.\d+)?$/u).nullable().array()
const indices = index.nullable().array()
const quality = z.object({
  column: z.string(),
  status: z.enum(['VERIFIED', 'UNCHECKED', 'SUSPECT']).nullable(),
  completeness: z.enum(['complete', 'partial']).nullable(),
  finality: z.enum(['final', 'provisional', 'unknown']).nullable(),
  coverageState: z.enum(['usable', 'absent', 'links_missing', 'links_wrong']).nullable(),
  issues: z.string().array(),
})

// Both projections validate the columnar contract before a dictionary index becomes a winner.
const mayorColumns = z.object({
  publicationId: count,
  occurrenceKey: z.string(),
  office: z.string(),
  requestedCountyCode: z.string().nullable(),
  unmatched: z.object({ count: index, placeKeys: z.string().regex(/^uat:[1-9]\d{0,6}$/u).array() }),
  siruta: z.string().regex(/^[1-9]\d{0,6}$/u).array(),
  name: z.string().array(),
  countyCode: z.string().nullable().array(),
  leader: indices,
  awarded: indices,
  tied: z.boolean().nullable().array(),
  competitors: z.object({ kind: z.enum(ELECTION_COMPETITOR_KINDS), actorKey: z.string().nullable(), label: z.string() }).array(),
  qualityDefaults: quality.array(),
  qualityExceptions: z.object({ placeIndex: index, quality }).array(),
})
export type MayorTable = z.infer<typeof mayorColumns>

const referencesValid = (table: MayorTable, values: readonly (number | null)[]) =>
  values.length === table.siruta.length && values.every((value) => value === null || value < table.competitors.length)

function validRoster(table: MayorTable): boolean {
  const size = table.siruta.length
  return new Set(table.siruta).size === size && [table.name, table.countyCode, table.tied].every((column) => column.length === size)
    && referencesValid(table, table.leader) && referencesValid(table, table.awarded)
    && table.qualityExceptions.every(({ placeIndex }) => placeIndex < size)
    && table.unmatched.placeKeys.length === table.unmatched.count && new Set(table.unmatched.placeKeys).size === table.unmatched.count
}

export const mayorTableSchema = mayorColumns.refine(validRoster, 'Invalid UAT roster or competitor reference')

const voteColumn = z.object({ votes: counts, share: percentages })

export const electionUatTableSchema = mayorColumns.extend({
  registered: counts, voted: counts, valid: counts, reportedVotes: counts, participationPercent: percentages,
  runnerUp: indices, leaderVotes: counts, runnerUpVotes: counts, marginVotes: counts, marginPoints: percentages,
  competitorCount: indices, actorVotes: voteColumn.extend({ actorKey: z.string() }).array(), optionVotes: voteColumn.extend({ label: z.string() }).array(),
}).refine(validRoster, 'Invalid UAT roster or competitor reference').refine((table) =>
  referencesValid(table, table.runnerUp) && [table.registered, table.voted, table.valid, table.reportedVotes, table.participationPercent,
    table.leaderVotes, table.runnerUpVotes, table.marginVotes, table.marginPoints, table.competitorCount, ...[...table.actorVotes, ...table.optionVotes].flatMap(({ votes, share }) => [votes, share])]
    .every((column) => column.length === table.siruta.length), 'Misaligned UAT figures')

export type ElectionUatTable = z.infer<typeof electionUatTableSchema>
