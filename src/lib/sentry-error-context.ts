const errorCodes = [
  "browser_error",
  "graphql_timeout",
  "graphql_network_error",
  "graphql_http_error",
  "graphql_response_error",
  "graphql_invalid_response",
  "graphql_request_failed",
  "map_grouped_series_failed",
  "storage_invalid_json",
  "storage_unsupported_version",
  "worker_failure",
] as const;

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
  "ElectionsChamberCounties",
  "ElectionsCountyTurnout",
  "ElectionsPresidentCounties",
  "EntityAnalytics",
  "EntityIdentity",
  "EntitySearch",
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

export type SentryErrorCode = (typeof errorCodes)[number];
export type SentryWorkerName = (typeof workers)[number];

const allowedErrorCodes: ReadonlySet<unknown> = new Set(errorCodes);
const allowedWorkers: ReadonlySet<unknown> = new Set(workers);
type ErrorTags = {
  error_code: SentryErrorCode;
  operation?: string;
  worker?: SentryWorkerName;
  route_template?: string;
};

// Keep the classification off the Error's public properties and out of its message.
const errorContext = new WeakMap<Error, Pick<ErrorTags, "error_code" | "operation" | "worker">>();

export function markSentryError<T extends Error>(
  error: T,
  context: Pick<ErrorTags, "error_code" | "operation" | "worker">,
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
  if (tags.error_code === "worker_failure" && allowedWorkers.has(worker)) {
    tags.worker = worker as SentryWorkerName;
  } else if (typeof operation === "string" && operations.has(operation)) {
    tags.operation = operation;
  }
  return tags;
}
