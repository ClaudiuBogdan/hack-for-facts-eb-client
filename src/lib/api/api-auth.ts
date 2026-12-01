import { ApiAuthRequiredError, isAuthRequiredBody } from './auth-required'
import { API_FETCH_REFERRER_POLICY } from './fetch-options'
import { fetchApi } from './request-credentials'

/** Fetch a first-party API response and expose paging refusals as a typed error. */
export async function apiFetch(url: string, init: RequestInit = {}): Promise<Response> {
  const response = await fetchApi(url, { referrerPolicy: API_FETCH_REFERRER_POLICY, ...init })
  if (response.status === 401) {
    const body: unknown = await response
      .clone()
      .json()
      .catch(() => null)
    if (isAuthRequiredBody(response.status, body)) throw new ApiAuthRequiredError()
  }
  return response
}
