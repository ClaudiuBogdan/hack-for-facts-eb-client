/**
 * Live company data via the redesign GraphQL API. All requests go through the
 * shared `graphqlQuery` transport; raw responses are Zod-parsed then mapped
 * onto the UI's `PrivateCompanyProfile` / name-resolve types.
 *
 * A registry-bound read carries the scope the page pinned; an answer under
 * another one is refused (`CompanyRegistryScopeMovedError`), never kept.
 */
import type { PrivateCompanyProfile, PrivateCompanyPublicMoney, PrivateCompanyStatementFiles } from '@/schemas/private-company'
import { GraphQLRequestError, graphqlQuery } from '@/lib/graphql/graphql-client'
import type { CompanyResolveRequest, CompanyResolveResult } from '@/schemas/private-company-search'
import type { CompanyMainActivityHistoryKind, CompanyMainActivityHistoryResult } from '@/schemas/private-company-main-activity'
import {
  COMPANY_MAIN_ACTIVITY_HISTORY_QUERY,
  companyProfileDocuments,
  type CompanyProfileDocuments,
  COMPANY_PUBLIC_MONEY_QUERY,
  COMPANY_RESOLVE_RESULT_QUERY,
  COMPANY_STATEMENT_FILES_QUERY,
  companyMainActivityHistoryResponseSchema,
  companyProfileResponseSchema,
  companyPublicMoneyResponseSchema,
  companyResolveResultResponseSchema,
  companyStatementFilesResponseSchema,
} from './graphql/company-queries'
import { mapCompanyProfile, mapCompanyPublicMoney, mapCompanyResolveResult, mapCompanyStatementFiles } from './graphql/company-mappers'
import { mapRegistryEnvelope } from './graphql/company-registry-graphql'
import { assertRegistryScope, classifyRegistryError } from './company-registry-errors'

/** Every error the API sent is the derived activity's alone (`company.activitySelection`): the rest of the company was served. */
export function isActivitySelectionOnlyError(error: unknown): boolean {
  if (!(error instanceof GraphQLRequestError) || error.graphQLErrors.length === 0) return false
  return error.graphQLErrors.every((entry) => entry.path?.length === 2 && entry.path[0] === 'company' && entry.path[1] === 'activitySelection')
}

const PRE_ACTIVITY_FIELD = /^Cannot query field "(activitySelection|classState)" on type "(Company|CompanyCaenActivity|CompanyRegistryCaenObservation)"/u

/**
 * An API from before the derived activity rejected the document at validation
 * (`Cannot query field "activitySelection" | "classState"`): nothing was read,
 * and the older document is the answer it can give.
 */
export function isPreActivityApiError(error: unknown): boolean {
  if (!(error instanceof GraphQLRequestError) || error.graphQLErrors.length === 0) return false
  return error.graphQLErrors.every((entry) => PRE_ACTIVITY_FIELD.test(entry.message))
}

/**
 * The GraphQL validation messages of an API from before the ANAF-assumed main
 * activity, for exactly its new names: the `Company.mainActivity` field, the
 * two `CompanyCaenActivity` flags, the `Query.companyMainActivityHistory`
 * root, the history's kind enum type and its arguments. Anchored on the whole
 * message (graphql-js may append a „Did you mean" suggestion), so no other
 * error — a privacy refusal, `SERVICE_UNAVAILABLE` („the main activity
 * changed during the request; retry"), an unknown enum value, a transport
 * failure, another field — ever reads as an older API.
 */
const PRE_MAIN_PROFILE_MESSAGES: readonly RegExp[] = [
  /^Cannot query field "mainActivity" on type "Company"\.(?: Did you mean .+\?)?$/u,
  /^Cannot query field "(?:isMainCaen|matchesAssumedMainCode)" on type "CompanyCaenActivity"\.(?: Did you mean .+\?)?$/u,
]
const PRE_MAIN_HISTORY_MESSAGES: readonly RegExp[] = [
  /^Cannot query field "companyMainActivityHistory" on type "Query"\.(?: Did you mean .+\?)?$/u,
  /^Unknown type "CompanyMainActivityHistoryKind"\.(?: Did you mean .+\?)?$/u,
  /^Unknown argument "(?:kind|first|after)" on field "Query\.companyMainActivityHistory"\.(?: Did you mean .+\?)?$/u,
]

/**
 * Every error is one of these validation messages (and there is one): the API
 * rejected the document for not knowing them. A validation error has no
 * `path`; an execution error (one with a path) never matches, whatever it says.
 */
function onlyRejected(error: unknown, messages: readonly RegExp[]): boolean {
  if (!(error instanceof GraphQLRequestError) || error.graphQLErrors.length === 0) return false
  return error.graphQLErrors.every((entry) => (entry.path?.length ?? 0) === 0 && typeof entry.message === 'string' && messages.some((pattern) => pattern.test(entry.message)))
}

/** An API from before the main activity rejected the profile's main fields, and nothing else. */
export function isPreMainActivityApiError(error: unknown): boolean {
  return onlyRejected(error, PRE_MAIN_PROFILE_MESSAGES)
}

/** An API from before the main activity rejected the history root (its field, kind type or arguments), and nothing else. */
export function isPreMainActivityHistoryApiError(error: unknown): boolean {
  return onlyRejected(error, PRE_MAIN_HISTORY_MESSAGES)
}

/**
 * An API from before the derived activity: it rejects those fields and —
 * newer still — the main activity's, at once. The older document, without
 * either, is its answer.
 */
function isPreActivityAndMainApiError(error: unknown): boolean {
  if (!onlyRejected(error, [PRE_ACTIVITY_FIELD, ...PRE_MAIN_PROFILE_MESSAGES])) return false
  return (error as GraphQLRequestError).graphQLErrors.some((entry) => PRE_ACTIVITY_FIELD.test(entry.message))
}

const ask = (document: string, cui: string, signal?: AbortSignal) => graphqlQuery<unknown>(document, { cui }, { operationName: 'company', signal })

const PROFILE_DOCUMENTS = companyProfileDocuments(true)
const PROFILE_DOCUMENTS_WITHOUT_ELIGIBILITY = companyProfileDocuments(false)
const PROFILE_DOCUMENTS_WITHOUT_MONEY = companyProfileDocuments(true, false)
const PROFILE_DOCUMENTS_WITHOUT_ELIGIBILITY_OR_MONEY = companyProfileDocuments(false, false)

const PRE_ELIGIBILITY_FIELD = /^Cannot query field "legalPersonEligibility" on type "CompanyRegistryCuiProfile"\.(?: Did you mean .+\?)?$/u

/**
 * An API from before the legal-person eligibility (server c5309c8c, 5 Oct 2026; not on the server's `main`) rejected
 * that field at validation, alone or together with the older APIs' own refusals. The same chain is then asked
 * without it, and the profile reads closed (`isCompanyProfileOpen`).
 */
export function isPreEligibilityApiError(error: unknown): boolean {
  if (!onlyRejected(error, [PRE_ELIGIBILITY_FIELD, PRE_ACTIVITY_FIELD, ...PRE_MAIN_PROFILE_MESSAGES])) return false
  return (error as GraphQLRequestError).graphQLErrors.some((entry) => PRE_ELIGIBILITY_FIELD.test(entry.message))
}

/**
 * The profile as the API can serve it. Every fallback is an exact, named
 * reason — never a guess from an error:
 *
 * - an API from before the derived activity (it rejects those fields at
 *   validation, and the main activity's with them): the older document,
 *   exactly as the profile read before;
 * - an API from before the main activity alone (it rejects only the main
 *   fields): the same document without them — nothing new is shown;
 * - the derived activity alone refused at execution: the document without
 *   it, the selection said to be unavailable (the main activity, already
 *   validated, still asked).
 *
 * - an API from before the legal-person eligibility: the same chain without
 *   it, the profile then closed to indexing and agents.
 *
 * Any other error fails the read as before: a privacy refusal, a main
 * activity that changed during the request, an unknown value, the network.
 *
 * `publicMoney: false` asks every document without the public money, which
 * the answer then carries as null, marked unread (`publicMoneyUnread`: the
 * company page reads it on its own, `fetchCompanyPublicMoneyLive`).
 */
export async function fetchPrivateCompanyProfileLive(
  cui: string,
  signal?: AbortSignal,
  { publicMoney = true }: { readonly publicMoney?: boolean } = {},
): Promise<PrivateCompanyProfile | null> {
  let profile: PrivateCompanyProfile | null
  try {
    profile = await readProfileChain(cui, signal, publicMoney ? PROFILE_DOCUMENTS : PROFILE_DOCUMENTS_WITHOUT_MONEY)
  } catch (error) {
    if (!isPreEligibilityApiError(error)) throw error
    profile = await readProfileChain(cui, signal, publicMoney ? PROFILE_DOCUMENTS_WITHOUT_ELIGIBILITY : PROFILE_DOCUMENTS_WITHOUT_ELIGIBILITY_OR_MONEY)
  }
  // Not asked: unknown, never "none" — whatever an answer might carry for a field it was not asked.
  return profile && !publicMoney ? { ...profile, publicMoney: null, publicMoneyUnread: true } : profile
}

/**
 * The company's public money alone (`COMPANY_PUBLIC_MONEY_QUERY`), as the profile carried it: null for none, and for
 * a CUI the API knows no company under. Every failure is a failure, never "none".
 */
export async function fetchCompanyPublicMoneyLive(cui: string, signal?: AbortSignal): Promise<PrivateCompanyPublicMoney | null> {
  const data = await graphqlQuery<unknown>(COMPANY_PUBLIC_MONEY_QUERY, { cui }, { operationName: 'companyPublicMoney', signal })
  return mapCompanyPublicMoney(companyPublicMoneyResponseSchema.parse(data))
}

async function readProfileChain(cui: string, signal: AbortSignal | undefined, documents: CompanyProfileDocuments): Promise<PrivateCompanyProfile | null> {
  let data: unknown
  let selectionUnavailable = false
  let main = true
  try {
    data = await ask(documents.current, cui, signal)
  } catch (error) {
    if (isPreActivityApiError(error) || isPreActivityAndMainApiError(error)) {
      // An older API: the profile exactly as it read before (no selection, no class states, no main activity).
      data = await ask(documents.legacy, cui, signal)
    } else if (isActivitySelectionOnlyError(error)) {
      // The selection alone was refused (an edition holding more observation groups than the
      // server bounds): the company again without it, the selection said to be unavailable.
      data = await ask(documents.withoutSelection, cui, signal)
      selectionUnavailable = true
    } else if (isPreMainActivityApiError(error)) {
      main = false
    } else {
      throw error
    }
  }
  if (!main) {
    // An API without the main activity: the current document without it, its own refusals as before.
    try {
      data = await ask(documents.withoutMain, cui, signal)
    } catch (error) {
      if (!isActivitySelectionOnlyError(error)) throw error
      data = await ask(documents.withoutSelectionOrMain, cui, signal)
      selectionUnavailable = true
    }
  }
  const parsed = companyProfileResponseSchema.parse(data)
  // company(cui) returns null for an unknown CUI → surface as 404 upstream.
  const profile = mapCompanyProfile(parsed)
  return profile && selectionUnavailable ? { ...profile, activitySelectionUnavailable: true } : profile
}

/**
 * The server's typed refusal of a main activity that moved while the request
 * settled (`SERVICE_UNAVAILABLE`, „the main activity changed during the
 * request; retry"). A failure to retry — never an older API, and never the
 * registry's own move (whose message shares the words).
 */
export function isMainActivityMovedError(error: unknown): boolean {
  return (
    error instanceof GraphQLRequestError &&
    error.graphQLErrors.some((entry) => entry.extensions?.code === 'SERVICE_UNAVAILABLE' && entry.message === 'the main activity changed during the request; retry')
  )
}

/** How many entries a history page asks for (the API bounds it to 1..50). */
export const MAIN_ACTIVITY_HISTORY_PAGE = 10

/**
 * A company's Ministry statements' file lines (CQA-14), read when a reader opens a Ministry year (trim step 2a).
 * Every failure is a failure, never an empty list: the year then says its files did not load.
 */
export async function fetchCompanyStatementFilesLive(cui: string, signal?: AbortSignal): Promise<readonly PrivateCompanyStatementFiles[]> {
  const data = await graphqlQuery<unknown>(COMPANY_STATEMENT_FILES_QUERY, { cui }, { operationName: 'companyStatementFiles', signal })
  return mapCompanyStatementFiles(companyStatementFilesResponseSchema.parse(data))
}

/**
 * One page of the ANAF-assumed main activity's history, newest first. The
 * page must be answered under `scopeKey`, the registry scope the profile was
 * read under (`CompanyRegistryScopeMovedError` otherwise); an API from before
 * the history root is `unsupported` (nothing is shown); every other failure
 * is a failure, never an empty history.
 */
export async function fetchCompanyMainActivityHistoryLive(
  request: { readonly cui: string; readonly kind: CompanyMainActivityHistoryKind; readonly after: string | null; readonly scopeKey: string },
  signal?: AbortSignal,
): Promise<CompanyMainActivityHistoryResult> {
  let data: unknown
  const variables = { cui: request.cui, kind: request.kind, first: MAIN_ACTIVITY_HISTORY_PAGE, ...(request.after ? { after: request.after } : {}) }
  const askHistory = (document: string) => graphqlQuery<unknown>(document, variables, { operationName: 'companyMainActivityHistory', signal })
  try {
    data = await askHistory(COMPANY_MAIN_ACTIVITY_HISTORY_QUERY)
  } catch (error) {
    if (isPreMainActivityHistoryApiError(error)) return { status: 'unsupported' }
    // A moved main activity fails as it came (the read retries it); only the registry's own refusals are classified.
    if (isMainActivityMovedError(error)) throw error
    throw classifyRegistryError(error)
  }
  const history = companyMainActivityHistoryResponseSchema.parse(data).companyMainActivityHistory
  if (history === null) return { status: 'not_public' }
  const registry = mapRegistryEnvelope(history.registry)
  assertRegistryScope(registry.scopeKey, request.scopeKey)
  if (history.kind !== request.kind) throw new Error(`companyMainActivityHistory answered ${history.kind} for ${request.kind}`)
  return {
    status: 'page',
    page: {
      state: history.state,
      kind: history.kind,
      outcomes: history.outcomes,
      evidence: history.evidence,
      // Only advance when the server reports both another page AND a cursor.
      nextCursor: history.hasNextPage && history.endCursor ? history.endCursor : null,
      scopeKey: registry.scopeKey,
    },
  }
}

/**
 * `companyResolveResult`: NAME/REGNUM send the page's accepted registry scope,
 * CAEN/COUNTY send none. A failure is a failure — the transport's error, or a
 * registry refusal (`classifyRegistryError`: the scope key refused as stale,
 * a scope that moved during the request) — never an empty answer; a
 * cancelled request rejects as it came. Whether the answer may be used is
 * checked by the caller (`acceptCompanyResolveResult`).
 */
export async function resolveCompaniesLive(request: CompanyResolveRequest, signal?: AbortSignal): Promise<CompanyResolveResult> {
  const variables = {
    dim: request.dim,
    q: request.q,
    limit: request.limit,
    ...('registryScope' in request ? { registryScope: request.registryScope } : {}),
  }
  let data: unknown
  try {
    data = await graphqlQuery<unknown>(COMPANY_RESOLVE_RESULT_QUERY, variables, { operationName: 'companyResolveResult', signal })
  } catch (error) {
    throw classifyRegistryError(error)
  }
  const parsed = companyResolveResultResponseSchema.parse(data)
  // Without an error the field is never null; if it is, nothing was answered — a failure, not zero hits.
  if (parsed.companyResolveResult === null) throw new Error('companyResolveResult answered nothing')
  return mapCompanyResolveResult(parsed.companyResolveResult)
}
