import type { PrivateCompanyProfile, PrivateCompanyPublicMoney, PrivateCompanyStatementFiles } from '@/schemas/private-company'
import type { CompanyMainActivityHistoryKind, CompanyMainActivityHistoryResult } from '@/schemas/private-company-main-activity'
import type { CompanyResolveRequest, CompanyResolveResult } from '@/schemas/private-company-search'
import { isPrivateCompanyMockEnabled } from '../lib/mock-mode'
import { assertRegistryScope } from './company-registry-errors'
import { fetchCompanyMainActivityHistoryLive, fetchCompanyPublicMoneyLive, fetchCompanyStatementFilesLive, fetchPrivateCompanyProfileLive, resolveCompaniesLive } from './private-company-api.live'

/** The example companies, for mock mode alone: loaded only there, never with a page that reads the API. */
const mockApi = () => import('./private-company-api.mock')

export type { CompanyResolveHit, CompanyResolveResult } from '@/schemas/private-company-search'

/**
 * `signal` lets a server read with a deadline stop the request it gives up on. `publicMoney: false` leaves the
 * public money out of the read (null in the answer): the company page reads it on its own (`fetchCompanyPublicMoney`).
 */
export async function fetchPrivateCompanyProfile(
  cui: string,
  signal?: AbortSignal,
  options: { readonly publicMoney?: boolean } = {},
): Promise<PrivateCompanyProfile | null> {
  if (isPrivateCompanyMockEnabled()) {
    const profile = await (await mockApi()).fetchPrivateCompanyProfileMock(cui)
    return profile && options.publicMoney === false ? { ...profile, publicMoney: null, publicMoneyUnread: true } : profile
  }
  return fetchPrivateCompanyProfileLive(cui, signal, options)
}

/** The company's public money alone, as the profile carries it (`privateCompanyPublicMoneySchema`): null for a CUI with no company. */
export async function fetchCompanyPublicMoney(cui: string, signal?: AbortSignal): Promise<PrivateCompanyPublicMoney | null> {
  if (isPrivateCompanyMockEnabled()) return (await mockApi()).fetchCompanyPublicMoneyMock(cui)
  return fetchCompanyPublicMoneyLive(cui, signal)
}

/**
 * A company's Ministry statements' file lines, read when a reader opens a Ministry year. The mock profiles were
 * never read with file lines, so mock mode serves none (no year lists files), never invented ones.
 */
export async function fetchCompanyStatementFiles(cui: string, signal?: AbortSignal): Promise<readonly PrivateCompanyStatementFiles[]> {
  if (isPrivateCompanyMockEnabled()) return []
  return fetchCompanyStatementFilesLive(cui, signal)
}

/**
 * A page of the ANAF-assumed main activity's history. The mock profiles carry
 * no main activity, so mock mode serves no history (`unsupported`: nothing
 * shown), never an invented one.
 */
export async function fetchCompanyMainActivityHistory(
  request: { readonly cui: string; readonly kind: CompanyMainActivityHistoryKind; readonly after: string | null; readonly scopeKey: string },
  signal?: AbortSignal,
): Promise<CompanyMainActivityHistoryResult> {
  if (isPrivateCompanyMockEnabled()) return { status: 'unsupported' }
  return fetchCompanyMainActivityHistoryLive(request, signal)
}

/**
 * `companyResolveResult`, live or over the fixtures, accepted only as the
 * request's own answer (`acceptCompanyResolveResult`). A failed read rejects
 * — a registry refusal classified (`CompanyRegistryScopeMovedError`, …), any
 * other failure as it came, a cancellation as an abort — and never resolves
 * to an empty answer.
 */
export async function resolveCompanies(request: CompanyResolveRequest, signal?: AbortSignal): Promise<CompanyResolveResult> {
  const result = isPrivateCompanyMockEnabled() ? await (await import('./private-company-search-api.mock')).resolveCompaniesMock(request) : await resolveCompaniesLive(request, signal)
  return acceptCompanyResolveResult(result, request)
}

/**
 * Whether an answer may be used — before anything shows or caches it. NAME
 * and REGNUM: it carries its registry scope, envelope and key agreeing, and
 * that scope is the one the request sent; zero hits included (an empty answer
 * under another scope is not this scope's "no match"). Another scope is
 * `CompanyRegistryScopeMovedError`; an answer without its scope is a failure.
 * CAEN and COUNTY: catalogs, answered with no scope — one carrying a registry
 * would claim an ONRC provenance the catalog does not have, and is refused.
 * Every hit is of the requested dimension.
 */
export function acceptCompanyResolveResult(result: CompanyResolveResult, request: CompanyResolveRequest): CompanyResolveResult {
  if (result.hits.some((hit) => hit.dim !== request.dim)) throw new Error(`companyResolveResult answered hits of another dimension than ${request.dim}`)
  if ('registryScope' in request) {
    if (result.registry === null || result.scopeKey === null || result.registry.scopeKey !== result.scopeKey) {
      throw new Error(`companyResolveResult answered ${request.dim} without its registry scope`)
    }
    assertRegistryScope(result.scopeKey, request.registryScope)
    return result
  }
  if (result.registry !== null || result.scopeKey !== null) throw new Error(`companyResolveResult answered the ${request.dim} catalog with a registry scope`)
  return result
}
