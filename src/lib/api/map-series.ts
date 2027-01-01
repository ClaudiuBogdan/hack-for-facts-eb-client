import { matchesFinancialMapGroups } from '@/lib/map-series/financial-groups';
import { createLogger } from '../logger';
import { fetchApi } from '@/lib/api/request-credentials';
import { getApiBaseUrl } from '@/config/env';
import { API_FETCH_REFERRER_POLICY } from './fetch-options';
import type {
  GroupedSeriesDataRequest,
  GroupedSeriesDataResponse,
} from '@/lib/map-series/interfaces';
import { GroupedSeriesDataResponseSchema } from '@/lib/map-series/interfaces';
import { effectiveTransferExclusion } from '@/lib/transfer-exclusion';
import { markSentryError } from '@/lib/sentry-error-context';

const logger = createLogger('map-series-client');

const GROUPED_SERIES_ENDPOINT_PATH = '/api/v1/advanced-map-analytics/grouped-series';
/** A grouped-series request the server answered with an HTTP error: its status and the server's error code. */
export class MapSeriesRequestError extends Error {
  readonly status?: number;
  readonly code?: string;

  constructor(message: string, options: { readonly status?: number; readonly code?: string } = {}) {
    super(message);
    this.name = 'MapSeriesRequestError';
    this.status = options.status;
    this.code = options.code;
  }
}

const UNAUTHORIZED_MESSAGE = 'Sign in required for advanced map analytics data.';
const FORBIDDEN_MESSAGE = 'Your account is not allowlisted for advanced map analytics access.';

interface GroupedSeriesApiRequest extends GroupedSeriesDataRequest {
  payload: {
    format: 'csv_wide_matrix_v1';
    compression: 'none';
  };
}

type GroupedSeriesApiSuccess = {
  ok: true;
  data: GroupedSeriesDataResponse;
};

type GroupedSeriesApiFailure = {
  ok: false;
  error: string;
  message?: string;
  code?: string;
  details?: unknown;
};

type GroupedSeriesApiEnvelope = GroupedSeriesApiSuccess | GroupedSeriesApiFailure;

function parseJsonSafely(raw: string): unknown {
  if (raw.trim().length === 0) {
    return null;
  }

  try {
    return JSON.parse(raw) as unknown;
  } catch {
    return null;
  }
}

function getEnvelopeMessage(payload: unknown): string | undefined {
  if (typeof payload !== 'object' || payload === null) {
    return undefined;
  }

  const record = payload as Record<string, unknown>;
  const message = record.message;
  return typeof message === 'string' && message.trim().length > 0 ? message : undefined;
}

/** The server names its error type in `error` (e.g. `InvalidInputError`); `code` where a handler sends one. */
function getEnvelopeErrorCode(payload: unknown): string | undefined {
  if (typeof payload !== 'object' || payload === null) {
    return undefined;
  }

  const record = payload as Record<string, unknown>;
  const code = record.code ?? record.error;
  return typeof code === 'string' && code.trim().length > 0 ? code : undefined;
}

function buildHttpErrorMessage(
  status: number,
  statusText: string,
  payload: unknown,
  raw: string
): string {
  if (status === 401) {
    return UNAUTHORIZED_MESSAGE;
  }

  if (status === 403) {
    return FORBIDDEN_MESSAGE;
  }

  const payloadMessage = getEnvelopeMessage(payload);
  if (payloadMessage !== undefined) {
    return `Advanced map analytics grouped-series request failed: ${payloadMessage}`;
  }

  const rawMessage = raw.trim();
  if (rawMessage.length > 0) {
    return `Advanced map analytics grouped-series request failed: ${status} ${statusText} - ${rawMessage}`;
  }

  return `Advanced map analytics grouped-series request failed: ${status} ${statusText}`;
}

/** The "exclude transfers" option, applied per series as the request is built (BUD-1WE7). */
function withEffectiveTransfers(series: GroupedSeriesDataRequest['series'][number]) {
  const filter = (series as { filter?: Record<string, unknown> }).filter
  if (!filter) return series
  if (series.type === 'line-items-aggregated-yearly') return { ...series, filter: effectiveTransferExclusion(filter, 'execution') }
  if (series.type === 'commitments-analytics') return { ...series, filter: effectiveTransferExclusion(filter, 'commitments') }
  return series
}

function buildRequestBody(request: GroupedSeriesDataRequest): GroupedSeriesApiRequest {
  return {
    granularity: request.granularity,
    series: request.series.map(withEffectiveTransfers) as GroupedSeriesDataRequest['series'],
    ...(request.groups === undefined ? {} : { groups: request.groups }),
    payload: {
      format: 'csv_wide_matrix_v1',
      compression: 'none',
    },
  };
}

export async function fetchGroupedSeriesData(
  request: GroupedSeriesDataRequest,
  { signal }: { readonly signal?: AbortSignal } = {}
): Promise<GroupedSeriesDataResponse> {
  const endpoint = `${getApiBaseUrl()}${GROUPED_SERIES_ENDPOINT_PATH}`;
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };

  try {
    logger.info('Fetching grouped-series series data', {
      granularity: request.granularity,
      seriesCount: request.series.length,
    });

    const usesPrivateDataset = request.series.some((series) => series.type === 'uploaded-map-dataset' && series.datasetId);
    const response = await fetchApi(endpoint, {
      method: 'POST',
      referrerPolicy: API_FETCH_REFERRER_POLICY,
      headers,
      body: JSON.stringify(buildRequestBody(request)),
      ...(signal ? { signal } : {}),
    }, usesPrivateDataset ? { required: true } : false);

    const rawText = await response.text();
    const parsed = parseJsonSafely(rawText);

    if (!response.ok) {
      throw new MapSeriesRequestError(
        buildHttpErrorMessage(response.status, response.statusText, parsed, rawText),
        { status: response.status, code: getEnvelopeErrorCode(parsed) }
      );
    }

    if (typeof parsed !== 'object' || parsed === null) {
      throw new Error('Advanced map analytics grouped-series API returned an invalid response payload.');
    }

    const envelope = parsed as GroupedSeriesApiEnvelope;
    if (envelope.ok !== true) {
      const message =
        getEnvelopeMessage(parsed) ?? 'Advanced map analytics grouped-series API returned an unknown error.';
      throw new Error(message);
    }

    const validationResult = GroupedSeriesDataResponseSchema.safeParse(envelope.data);
    if (!validationResult.success) {
      const firstIssue = validationResult.error.issues[0];
      const issueMessage = firstIssue?.message ?? 'unknown validation error';
      throw new Error(
        `Advanced map analytics grouped-series API returned invalid data: ${issueMessage}`
      );
    }

    if (validationResult.data.manifest.granularity !== request.granularity) {
      throw new Error('Advanced map analytics returned values for different map boundaries.');
    }
    if (!matchesFinancialMapGroups(request.groups ?? [], validationResult.data.groupValues)) {
      throw new Error('Advanced map analytics returned incomplete or mismatched group membership.');
    }
    return validationResult.data;
  } catch (error) {
    if (error instanceof Error) {
      markSentryError(error, { error_code: 'map_grouped_series_failed', operation: 'fetch_grouped_series' });
    }
    logger.error('Failed to fetch grouped-series series data', {
      error,
      granularity: request.granularity,
      seriesCount: request.series.length,
    });

    if (error instanceof Error) {
      throw error;
    }

    const wrappedError = new Error(
      'Failed to fetch grouped-series series data.',
    ) as Error & { cause: unknown };
    wrappedError.cause = error;
    throw wrappedError;
  }
}
