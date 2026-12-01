import { ApiAuthRequiredError, ApiAuthUnavailableError, isAuthRequiredBody } from './auth-required'
import { API_FETCH_REFERRER_POLICY } from './fetch-options'
import { resolveApiRequest } from './request-credentials'

/** Fetch a first-party API response and expose paging refusals as a typed error. */
export async function apiFetch(url: string, init: RequestInit = {}): Promise<Response> {
  const request = await resolveApiRequest(url, { referrerPolicy: API_FETCH_REFERRER_POLICY, ...init })
  const response = await fetch(request.url, request.init)
  if (response.status === 401) {
    const body: unknown = await response
      .clone()
      .json()
      .catch(() => null)
    if (isAuthRequiredBody(response.status, body)) {
      throw request.credentialUnavailable ? new ApiAuthUnavailableError() : new ApiAuthRequiredError()
    }
  }
  return response
}
