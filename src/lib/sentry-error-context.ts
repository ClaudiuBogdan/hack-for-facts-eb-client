const errorDescriptions = {
  browser_error: "Browser error",
  graphql_timeout: "GraphQL request timed out",
  graphql_network_error: "GraphQL network failure",
  graphql_http_error: "GraphQL HTTP error",
  graphql_response_error: "GraphQL response contained errors",
  graphql_invalid_response: "Invalid GraphQL response",
  graphql_request_failed: "GraphQL request failed",
  map_grouped_series_failed: "Map series request failed",
  storage_invalid_json: "Invalid JSON in local storage",
  storage_unsupported_version: "Unsupported local storage version",
  worker_failure: "Web worker failed",
} as const;

const workers = ["map-analytics-group-boundary"] as const;

// Only names defined by the app go to Sentry. A name from an unknown
// document or an API error body can contain request data.
const operations: ReadonlySet<unknown> = new Set([
  "AggregatedLineItems",
  "BudgetApprovedRecords",
  "BudgetApprovedSeries",
  "BudgetApprovedTotals",
  "BudgetExecutionObservations",
  "BudgetNationalCatalog",
  "BudgetNationalExecutionSeries",
  "BudgetNationalExecutionSeriesEvidence",
  "Datasets",
  "ElectionsChamberCounties",
  "ElectionsCountyTurnout",
  "ElectionsPresidentCounties",
  "EntityAnalytics",
  "EntityIdentity",
  "EntitySearch",
  "GetDatasets",
  "GetEntityBudget",
  "GetEntityLineItems",
  "GetEntityMetadata",
  "GetEntityRelationships",
  "GetEntityReports",
  "GetHeatmapCountyData",
  "GetHeatmapUATData",
  "LegislationFinderSearch",
  "MapPopulation",
  "PnrrCapabilities",
  "PnrrOverview",
  "PnrrProject",
  "PnrrProjects",
  "ProcurementContractAward",
  "ProcurementContractAwards",
  "ProcurementDaPurchase",
  "ProcurementDaPurchases",
  "fetch_grouped_series",
  "read_json_from_local_storage",
]);

export type SentryErrorCode = keyof typeof errorDescriptions;
export type SentryWorkerName = (typeof workers)[number];

const allowedErrorCodes: ReadonlySet<unknown> = new Set(Object.keys(errorDescriptions));
const allowedWorkers: ReadonlySet<unknown> = new Set(workers);
type ErrorTags = {
  error_code: SentryErrorCode;
  operation?: string;
  worker?: SentryWorkerName;
  http_status?: number;
  route_template?: string;
};

// Keep the classification off the Error's public properties and out of its message.
const errorContext = new WeakMap<Error, Omit<ErrorTags, "route_template">>();

export function markSentryError<T extends Error>(
  error: T,
  context: Omit<ErrorTags, "route_template">,
): T {
  errorContext.set(error, context);
  return error;
}

export function sentryGraphQLOperation(document: string): string | undefined {
  const name = /^\s*(?:query|mutation|subscription)\s+([_a-zA-Z][_a-zA-Z0-9]*)/u.exec(document)?.[1];
  return operations.has(name) ? name : undefined;
}

export function getSentryErrorContext(error: unknown) {
  return error instanceof Error ? errorContext.get(error) : undefined;
}

// A browser message can include the failed URL or an arbitrary property value.
// Match common failures locally and forward only a fixed description.
const browserFailures = [
  [/^Cannot read (?:properties|property) of null\b/, "Cannot read a property of null"],
  [/^Cannot read (?:properties|property) of undefined\b/, "Cannot read a property of undefined"],
  [/^(?:Failed to fetch dynamically imported module|Loading chunk .* failed|Importing a module script failed)/, "Failed to load a JavaScript module"],
  [/^(?:Failed to fetch|Load failed|NetworkError when attempting to fetch resource)/, "Browser network request failed"],
  [/^Minified React error #\d+/, "React runtime error"],
  [/ is not a function\b/, "Called a value that is not a function"],
  [/ is not defined\b/, "Referenced an undefined variable"],
  [/^Maximum call stack size exceeded/, "Maximum call stack size exceeded"],
] as const;

export function describeSentryError(tags: ErrorTags, message: unknown): string {
  if (tags.error_code === "browser_error" && typeof message === "string") {
    const failure = browserFailures.find(([pattern]) => pattern.test(message));
    if (failure) return failure[1];
  }
  return [errorDescriptions[tags.error_code], tags.http_status, tags.operation ?? tags.worker]
    .filter(Boolean).join(" · ");
}

export function limitSentryErrorTags(
  input: Record<string, unknown>,
  routeTemplates?: ReadonlySet<string>,
): ErrorTags {
  const { error_code, operation, worker, route_template } = input;
  const tags: ErrorTags = {
    error_code: allowedErrorCodes.has(error_code) ? error_code as SentryErrorCode : "browser_error",
  };
  if (typeof route_template === "string" && routeTemplates?.has(route_template)) {
    tags.route_template = route_template;
  }
  const status = input.http_status;
  if (tags.error_code === "graphql_http_error" && typeof status === "number" &&
      Number.isInteger(status) && status >= 100 && status <= 599) {
    tags.http_status = status;
  }
  if (tags.error_code === "worker_failure" && allowedWorkers.has(worker)) {
    tags.worker = worker as SentryWorkerName;
  } else if (typeof operation === "string" && operations.has(operation)) {
    tags.operation = operation;
  }
  return tags;
}
