import { createLogger } from "../logger";
import { withGraphQLPaging } from "./graphql-paging";
import type { ApiRequest } from "./request-credentials";
import { ApiAuthRequiredError, ApiAuthUnavailableError, hasAuthRequiredEntry, isAuthRequiredBody } from "./auth-required";
import { getApiBaseUrl } from "@/config/env";
import { API_FETCH_REFERRER_POLICY } from "./fetch-options";
import { markSentryError, sentryGraphQLOperation, type SentryErrorCode } from "@/lib/sentry-error-context";

const logger = createLogger("graphql-client");

interface GraphQLResponse<T> {
  data?: T;
  errors?: Array<{
    message: string;
    locations?: Array<{
      line: number;
      column: number;
    }>;
    path?: string[];
    extensions?: Record<string, unknown>;
  }>;
}

type GraphQLErrorLike = {
  message?: unknown;
  [key: string]: unknown;
};

const summarizeValue = (value: unknown): string => {
  if (value == null) return String(value);
  if (typeof value === "string") return value;
  if (value instanceof Error) return value.message || value.name;
  if (typeof value === "object") {
    try {
      return JSON.stringify(value);
    } catch {
      return String(value);
    }
  }
  return String(value);
};

const formatGraphQLErrorMessages = (errors: unknown[]): string => {
  const messages = errors.map((entry) => {
    if (!entry) return "Unknown error";
    if (typeof entry === "string") return entry;
    if (entry instanceof Error) return entry.message || entry.name;
    if (typeof entry === "object") {
      const errorLike = entry as GraphQLErrorLike;
      if (typeof errorLike.message === "string") return errorLike.message;
      return summarizeValue(errorLike);
    }
    return summarizeValue(entry);
  });

  const filtered = messages.filter((message) => message.trim().length > 0);
  return filtered.length > 0 ? filtered.join(", ") : "Unknown GraphQL error";
};

const parseJsonSafely = (text: string): unknown => {
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
};

const buildHttpErrorMessage = (response: Response, payload: unknown, rawText: string): string => {
  if (Array.isArray(payload)) {
    return `GraphQL request failed: ${response.status} ${response.statusText} - ${formatGraphQLErrorMessages(payload)}`;
  }
  if (payload && typeof payload === "object") {
    const maybeErrors = (payload as GraphQLResponse<unknown>).errors;
    if (Array.isArray(maybeErrors) && maybeErrors.length > 0) {
      return `GraphQL request failed: ${response.status} ${response.statusText} - ${formatGraphQLErrorMessages(maybeErrors)}`;
    }
    return `GraphQL request failed: ${response.status} ${response.statusText} - ${summarizeValue(payload)}`;
  }
  if (rawText) {
    return `GraphQL request failed: ${response.status} ${response.statusText} - ${rawText}`;
  }
  return `GraphQL request failed: ${response.status} ${response.statusText}`;
};

/** The `errors` entries of a parsed GraphQL body (an object or a bare error array), else none. */
const errorEntriesOf = (payload: unknown): readonly unknown[] => {
  if (Array.isArray(payload)) return payload;
  if (payload && typeof payload === "object" && Array.isArray((payload as GraphQLResponse<unknown>).errors)) {
    return (payload as GraphQLResponse<unknown>).errors as unknown[];
  }
  return [];
};

/** `query MyThing(...)` / `mutation MyThing(...)` → `MyThing`. */
const operationName = (document: string): string =>
  /\b(?:query|mutation|subscription)\s+(\w+)/u.exec(document)?.[1] ?? "anonymous";

export interface GraphQLRequestOptions {
  /**
   * Skip session authentication. For public
   * reads (the INS surface) a stale token turns an otherwise-public request
   * into a 401 before any resolver runs — sending no header is strictly safer.
   */
  skipAuth?: boolean;
  /** Abort signal threaded to fetch (route loaders / TanStack Query). */
  signal?: AbortSignal;
}

/**
 * Simple GraphQL client to make queries to the server
 */
export async function graphqlRequest<T = unknown>(
  query: string,
  variables?: Record<string, unknown>,
  options?: GraphQLRequestOptions
): Promise<T> {
  const endpoint = `${getApiBaseUrl()}/graphql`;
  return withGraphQLPaging(endpoint, {
    method: "POST",
    referrerPolicy: API_FETCH_REFERRER_POLICY,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ query, variables }),
    signal: options?.signal,
  }, query, options?.skipAuth ? "skip" : "public", (request) => readGraphQLResponse<T>(request, query, variables));
}

async function readGraphQLResponse<T>(request: ApiRequest, query: string, variables?: Record<string, unknown>): Promise<T> {
  let code: SentryErrorCode = "graphql_network_error";
  let httpStatus: number | undefined;
  try {
    // Operation name and variable KEYS only — never the values.
    //
    // `logger.info` becomes a Sentry breadcrumb, and this line sits on the
    // shared legacy transport, so it was shipping every variable of every
    // legacy request: entity search terms, and whatever else any other caller
    // passes. Names are enough to correlate a request; values are the payload
    // (SEARCH_LAYER_REVIEW_2026-08-25.md F15).
    logger.info("Making GraphQL request", {
      operation: operationName(query),
      variableKeys: variables === undefined ? [] : Object.keys(variables),
    });

    const response = await fetch(request.url, request.init);
    const rawText = await response.text();
    const parsed = parseJsonSafely(rawText);

    // A later page refused to a visitor who is not signed in (owner, 1 December 2026): typed, never retried.
    if (isAuthRequiredBody(response.status, parsed) || hasAuthRequiredEntry(errorEntriesOf(parsed))) {
      throw new ApiAuthRequiredError();
    }

    if (!response.ok) {
      code = "graphql_http_error";
      httpStatus = response.status;
      throw new Error(buildHttpErrorMessage(response, parsed, rawText));
    }

    code = "graphql_invalid_response";
    if (Array.isArray(parsed)) {
      code = "graphql_response_error";
      throw new Error(`GraphQL returned error array: ${formatGraphQLErrorMessages(parsed)}`);
    }

    if (!parsed || typeof parsed !== "object") {
      throw new Error(
        `GraphQL returned unexpected response type: ${parsed === null ? "null" : typeof parsed}`
      );
    }

    const result = parsed as GraphQLResponse<T>;

    if (Array.isArray(result.errors) && result.errors.length > 0) {
      code = "graphql_response_error";
      throw new Error(`GraphQL errors: ${formatGraphQLErrorMessages(result.errors)}`);
    }

    if (!("data" in result)) {
      throw new Error("GraphQL response missing data field");
    }

    if (!result.data) {
      throw new Error("GraphQL response contains no data");
    }

    return result.data;
  } catch (error) {
    // The sign-in refusal is a state the list shows, not a failure to alert on.
    if (error instanceof ApiAuthRequiredError || error instanceof ApiAuthUnavailableError) throw error;
    if (error instanceof Error && error.name !== "AbortError") {
      markSentryError(error, {
        error_code: error.name === "TimeoutError" ? "graphql_timeout" : code,
        http_status: httpStatus,
        operation: sentryGraphQLOperation(query),
      });
    }
    logger.error("GraphQL request failed", {}, error instanceof Error ? error : undefined);
    if (error instanceof Error) {
      throw error;
    }
    const wrappedError = new Error(
      `GraphQL request failed: ${summarizeValue(error)}`,
    ) as Error & { cause: unknown };
    wrappedError.cause = error;
    throw wrappedError;
  }
}
