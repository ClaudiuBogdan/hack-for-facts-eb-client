import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/logger', () => ({
  createLogger: vi.fn(() => ({
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
    debug: vi.fn(),
  })),
}));


vi.mock('@/config/env', () => ({
  getApiBaseUrl: vi.fn(() => 'https://api.example.com'),
}));

import { authStore, resetAuthStoreForTests } from '@/lib/auth/auth-store';
import { configureBrowserApi } from './request-credentials';
import { ApiAuthRequiredError, ApiAuthUnavailableError } from './auth-required';
import { getSentryErrorContext } from '@/lib/sentry-error-context';
import { graphqlRequest } from './graphql';
import { API_FETCH_REFERRER_POLICY } from './fetch-options';

describe('graphql api', () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    configureBrowserApi();
    resetAuthStoreForTests();
    vi.stubGlobal('fetch', fetchMock);
  });

  it('uses origin referrer policy for graphql requests', async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      status: 200,
      statusText: 'OK',
      text: vi.fn().mockResolvedValue(JSON.stringify({ data: { ok: true } })),
    } satisfies Partial<Response>);

    await graphqlRequest<{ ok: boolean }>('query TestQuery { ok }');

    expect(fetchMock).toHaveBeenCalledWith(
      'https://api.example.com/graphql',
      expect.objectContaining({
        method: 'POST',
        referrerPolicy: API_FETCH_REFERRER_POLICY,
      })
    );
  });

  it('keeps the HTTP status and dataset operation separate from the raw failure', async () => {
    fetchMock.mockResolvedValueOnce(new Response("private response", { status: 502 }));
    const error = await graphqlRequest("query Datasets { datasets { nodes { id } } }")
      .catch((failure: unknown) => failure);
    expect(getSentryErrorContext(error)).toEqual({
      error_code: "graphql_http_error", http_status: 502, operation: "Datasets",
    });
  });

  it.each(['anonymous', 'unavailable'] as const)('reports a gated legacy query according to the %s credential state', async (state) => {
    if (state === 'anonymous') authStore.publishAnonymous();
    configureBrowserApi({ localProxy: true, getBearer: async () => null, waitForClerk: async () => false });
    fetchMock.mockResolvedValueOnce(Response.json({ data: null, errors: [{ extensions: { code: 'AUTH_REQUIRED' } }] }));
    await expect(graphqlRequest('query { gated }')).rejects.toBeInstanceOf(
      state === 'anonymous' ? ApiAuthRequiredError : ApiAuthUnavailableError
    );
    expect(fetchMock).toHaveBeenCalledWith('/backend/graphql', expect.objectContaining({ credentials: 'same-origin' }));
  });
});
