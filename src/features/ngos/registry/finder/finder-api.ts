import { z } from 'zod'
import { getApiBaseUrl } from '@/config/env'
import { fetchApi } from '@/lib/api/request-credentials'
import { graphqlQuery, GraphQLRequestError } from '@/lib/graphql/graphql-client'
import { withDeadline } from '@/lib/ssr/deadline-signal'
import { snapshotFields, snapshotSchema } from '../api'
import { ACTIVITIES, CONFLICTS, REASONS, RELATIONS, SPECIAL_GROUPS, SIGNAL_KINDS, SIGNAL_VALUES, SOURCES, STATEMENT_STATES, TRENDS } from './finder-contract'

/**
 * The finder's list and its file. Both carry the visitor's token and are
 * answered for that visitor alone; the API decides who may ask.
 */

/** A word of the contract; one the page does not know is null, never an error. */
const word = <T extends string>(known: readonly T[]) => z.string().transform((value): T | null => known.find((item) => item === value) ?? null)

const incomeSchema = z.object({
  fiscalYear: z.number().int(),
  /** Null: the statement's field is blank. */
  amount: z.string().nullable(),
  /** True: flagged; false: no rule matched; null: not assessed. */
  suspected: z.boolean().nullable(),
  sourceUrl: z.string().nullable(),
  sourceRowNumber: z.number().int(),
})

const signalSchema = z.object({
  kind: word(SIGNAL_KINDS),
  value: word(SIGNAL_VALUES),
  fiscalYear: z.number().int().nullable(),
  asOf: z.string().nullable(),
  source: word(SOURCES),
  sourceUrl: z.string().nullable(),
})

const rowSchema = z.object({
  id: z.string(),
  registryNumber: z.string(),
  registrationDate: z.string().nullable(),
  name: z.string().nullable(),
  nameWithheld: z.boolean(),
  category: z.string().nullable(),
  status: z.string().nullable(),
  county: z.string().nullable(),
  countyCode: z.string().nullable(),
  locality: z.string().nullable(),
  cui: z.string().nullable(),
  conflicts: z.array(word(CONFLICTS)),
  statementState: word(STATEMENT_STATES),
  income: z.array(incomeSchema),
  incomeTrend: word(TRENDS).nullable(),
  activity: word(ACTIVITIES),
  activityReason: word(REASONS).nullable(),
  signals: z.array(signalSchema),
  /** The row's place in the user's own list; null where the question carries none. */
  relation: word(RELATIONS).nullable(),
  /** The one of the six groups its type or its name points to. */
  outOfFocus: word(SPECIAL_GROUPS).nullable(),
})

const countSchema = z.array(z.object({ value: z.string().nullable(), count: z.number().int() }))

const pageSchema = z.object({
  ngoFinder: z.object({
    edges: z.array(z.object({ node: rowSchema })),
    pageInfo: z.object({ hasNextPage: z.boolean(), endCursor: z.string().nullable() }),
    totalCount: z.number().int(),
    unclearCountyCount: z.number().int().nullable(),
    /** Rows without a linked fiscal code: a list cannot know them. */
    withoutCodeCount: z.number().int(),
    /** Rows of the six groups in the whole question, shown or hidden. */
    outOfFocusCount: z.number().int(),
    /** Null: not available. Absent past the first page, which does not ask for them. */
    counts: z.object({ county: countSchema, category: countSchema, status: countSchema, activity: countSchema, relation: countSchema.nullable() }).nullish(),
    loadedYears: z.array(z.number().int()),
    snapshot: snapshotSchema,
  }),
})

export type FinderIncome = z.infer<typeof incomeSchema>
export type FinderSignal = z.infer<typeof signalSchema>
export type FinderRow = z.infer<typeof rowSchema>
export type FinderPage = z.infer<typeof pageSchema>['ngoFinder']
export type FinderCounts = NonNullable<FinderPage['counts']>

const COUNT = '{ value count }'
export const FINDER_QUERY = `query NgoFinder($filter: NgoFinderFilter, $includeNeighbours: Boolean, $hideOutOfFocus: Boolean, $ownList: [[String!]!], $first: Int, $after: String, $withCounts: Boolean!) {
  ngoFinder(filter: $filter, includeNeighbours: $includeNeighbours, hideOutOfFocus: $hideOutOfFocus, ownList: $ownList, first: $first, after: $after) {
    edges { node {
      id registryNumber registrationDate name nameWithheld category status county countyCode locality cui conflicts statementState
      income { fiscalYear amount suspected sourceUrl sourceRowNumber } incomeTrend activity activityReason
      signals { kind value fiscalYear asOf source sourceUrl } relation outOfFocus
    } }
    pageInfo { hasNextPage endCursor } totalCount unclearCountyCount withoutCodeCount outOfFocusCount loadedYears
    counts @include(if: $withCounts) { county ${COUNT} category ${COUNT} status ${COUNT} activity ${COUNT} relation ${COUNT} }
    snapshot { ${snapshotFields} }
  }
}`

const FORBIDDEN = 'FORBIDDEN'

export interface FinderSelection {
  readonly filter: Record<string, unknown>
  readonly includeNeighbours: boolean
  readonly hideOutOfFocus?: true
  /** The user's own list: its codes, by label. Only ever a variable: the API keeps a query's text, never its variables. */
  readonly ownList?: readonly (readonly string[])[]
}

/** One page of the finder's list, from a cursor; the counts come with the first. */
export async function fetchFinderPage(
  selection: FinderSelection,
  { first, after, signal }: { readonly first: number; readonly after: string | null; readonly signal?: AbortSignal | undefined },
): Promise<FinderPage> {
  const data = await graphqlQuery<unknown>(
    FINDER_QUERY,
    { ...selection, first, after, withCounts: after === null },
    { operationName: 'NgoFinder', auth: 'gated', expectedErrorCodes: [FORBIDDEN], ...(signal ? { signal } : {}) },
  )
  return pageSchema.parse(data).ngoFinder
}

/** The API refused the visitor: the permission is gone, or never was. */
export function isFinderRefusal(error: unknown): boolean {
  return error instanceof GraphQLRequestError && error.graphQLErrors.some((entry) => entry.extensions?.code === FORBIDDEN)
}

const LIST_CHECK_QUERY = 'query NgoFinderListCheck($codes: [String!]!) { ngoFinderListCheck(codes: $codes) { matched notFound } }'
const LIST_CHECK_DEADLINE_MS = 30_000
const listCheckSchema = z.object({ ngoFinderListCheck: z.object({ notFound: z.array(z.number().int().nonnegative()) }) })

/** Which of the codes stand on no organisation of the finder, by their place among those sent. */
export async function checkCodes(codes: readonly string[], signal: AbortSignal): Promise<ReadonlySet<number>> {
  const deadline = withDeadline(signal, LIST_CHECK_DEADLINE_MS) ?? signal
  const data = await graphqlQuery<unknown>(LIST_CHECK_QUERY, { codes }, { operationName: 'NgoFinderListCheck', auth: 'gated', expectedErrorCodes: [FORBIDDEN], signal: deadline })
  return new Set(listCheckSchema.parse(data).ngoFinderListCheck.notFound)
}

// ──────────────────────────────────────────────────────────── the file ──

export const FINDER_EXPORT_PATH = '/api/v1/ngos/finder/export'

export type ExportProblem =
  | { readonly kind: 'refused' | 'busy' | 'failed' }
  | { readonly kind: 'too-many'; readonly rowCount: number | null; readonly limit: number | null }

export class FinderExportError extends Error {
  constructor(readonly problem: ExportProblem) {
    super(`NGO finder export: ${problem.kind}`)
    this.name = 'FinderExportError'
  }
}

const tooManySchema = z.object({ rowCount: z.number().int(), limit: z.number().int() })

async function problemOf(response: Response): Promise<ExportProblem> {
  if (response.status === 401 || response.status === 403) return { kind: 'refused' }
  if (response.status === 429) return { kind: 'busy' }
  if (response.status !== 413) return { kind: 'failed' }
  const body = tooManySchema.safeParse(await response.json().catch(() => null))
  return { kind: 'too-many', rowCount: body.data?.rowCount ?? null, limit: body.data?.limit ?? null }
}

/** The selection as a CSV: the list's own rows, never a shortened file. Its first line names the columns, or the notes stand above it. */
export async function fetchFinderCsv(
  selection: FinderSelection,
  { includeNotes, ownListLabels }: { readonly includeNotes: boolean; /** The list's labels, for the file's column: the one time they are sent. */ readonly ownListLabels?: readonly string[] | undefined },
): Promise<{ readonly blob: Blob; readonly filename: string }> {
  const response = await fetchApi(
    `${getApiBaseUrl()}${FINDER_EXPORT_PATH}`,
    { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'text/csv, application/json' }, body: JSON.stringify({ ...selection, ...(includeNotes ? { includeNotes } : {}), ...(selection.ownList && ownListLabels ? { ownListLabels } : {}) }) },
    { required: true },
  )
  if (!response.ok) throw new FinderExportError(await problemOf(response))
  const filename = /filename="?([\w.-]+\.csv)"?/iu.exec(response.headers.get('Content-Disposition') ?? '')?.[1]
  return { blob: await response.blob(), filename: filename ?? 'ong-registru.csv' }
}
