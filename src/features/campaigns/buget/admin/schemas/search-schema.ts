import {
  type CampaignAdminNotificationsAuditFilters,
  type CampaignAdminNotificationsSearch,
  type CampaignAdminNotificationsTab,
  type CampaignAdminEntitiesFilters,
  type CampaignAdminEntityConfigExportFilters,
  type CampaignAdminEntityConfigFilters,
  type CampaignAdminEntityConfigSearch,
  type CampaignAdminEntityConfigSortKey,
  type CampaignAdminEntitiesSearch,
  type CampaignAdminEntitiesSortKey,
  type CampaignAdminInstitutionThreadsFilters,
  type CampaignAdminInstitutionThreadsSearch,
  type CampaignAdminFilterDraft,
  type CampaignAdminInstitutionThreadFilterDraft,
  type CampaignAdminQueueFilters,
  type CampaignAdminQueueSearch,
  type CampaignAdminUsersSearch,
  type CampaignAdminUserPageSearch,
} from "../types";
import {
  DEFAULT_CAMPAIGN_ADMIN_PAGE_LIMIT,
  isCampaignAdminUserInteractionsLocalSortKey,
} from "@/features/campaigns/buget/admin/constants";
import {
  toDateInputValue,
  toUtcRangeBoundary,
} from "@/features/campaigns/buget/admin/utils/date-inputs";
import {
  campaignAdminUserInteractionsRouteSearchSchema,
  campaignAdminUserPageRouteSearchSchema,
  campaignAdminUsersRouteSearchSchema,
  campaignAdminEntitiesRouteSearchSchema,
  campaignAdminEntityConfigRouteSearchSchema,
  campaignAdminNotificationsRouteSearchSchema,
  campaignAdminInstitutionThreadsRouteSearchSchema,
} from "./route-search";
export * from "./route-search";

type CampaignAdminUsersFilters = Pick<
  CampaignAdminUsersSearch,
  "query" | "entityCui"
>;

function getDefaultCampaignAdminEntitiesSortOrder(
  sortBy: CampaignAdminEntitiesSortKey,
) {
  return sortBy === "entityCui" ? "asc" : "desc";
}

function getDefaultCampaignAdminEntityConfigSortOrder(
  sortBy: CampaignAdminEntityConfigSortKey,
) {
  return sortBy === "entityCui" ? "asc" : "desc";
}

function omitUndefinedValues<T extends Record<string, unknown>>(
  input: T,
): Partial<T> {
  return Object.fromEntries(
    Object.entries(input).filter(([, value]) => value !== undefined),
  ) as Partial<T>;
}

function createSearchSignature(search: CampaignAdminQueueSearch): string {
  const {
    reviewSelectionKey,
    cursor,
    pageIndex,
    sortBy,
    sortOrder,
    ...searchWithoutSidebarState
  } = search;
  void reviewSelectionKey;
  void cursor;
  void pageIndex;
  void sortBy;
  void sortOrder;

  return JSON.stringify(searchWithoutSidebarState);
}

export type CampaignAdminInstitutionThreadsSearchConflictCode =
  | "closed_started"
  | "closed_pending"
  | "open_resolved";

export function normalizeCampaignAdminQueueSearch(
  input: unknown,
): CampaignAdminQueueSearch {
  const parsedSearch =
    campaignAdminUserInteractionsRouteSearchSchema.parse(input);
  const inputRecord =
    typeof input === "object" && input !== null
      ? (input as Record<string, unknown>)
      : {};
  const hasExplicitReviewStatus =
    Object.prototype.hasOwnProperty.call(inputRecord, "reviewStatus") ||
    parsedSearch.reviewStatusMode === "all";
  const hasOtherFilters =
    parsedSearch.phase !== undefined ||
    parsedSearch.interactionId !== undefined ||
    parsedSearch.lessonId !== undefined ||
    parsedSearch.entityCui !== undefined ||
    parsedSearch.scopeType !== undefined ||
    parsedSearch.payloadKind !== undefined ||
    parsedSearch.submissionPath !== undefined ||
    parsedSearch.userId !== undefined ||
    parsedSearch.recordKey !== undefined ||
    parsedSearch.recordKeyPrefix !== undefined ||
    parsedSearch.submittedAtFrom !== undefined ||
    parsedSearch.submittedAtTo !== undefined ||
    parsedSearch.updatedAtFrom !== undefined ||
    parsedSearch.updatedAtTo !== undefined ||
    parsedSearch.hasInstitutionThread !== undefined ||
    parsedSearch.threadPhase !== undefined;

  if (!hasExplicitReviewStatus && !hasOtherFilters) {
    return {
      ...parsedSearch,
      reviewStatus: "pending",
    };
  }

  return parsedSearch;
}

export function normalizeCampaignAdminUserPageSearch(
  input: unknown,
): CampaignAdminUserPageSearch {
  const parsedSearch = campaignAdminUserPageRouteSearchSchema.parse(input);

  return {
    ...parsedSearch,
    sortBy: parsedSearch.sortBy ?? "updatedAt",
    sortOrder: parsedSearch.sortOrder ?? "desc",
    workspaceTab: parsedSearch.workspaceTab ?? "interactions",
  };
}

export function normalizeCampaignAdminUsersSearch(
  input: unknown,
): CampaignAdminUsersSearch {
  const parsedSearch = campaignAdminUsersRouteSearchSchema.parse(input);

  return {
    ...parsedSearch,
    sortBy: parsedSearch.sortBy ?? "latestUpdatedAt",
    sortOrder: parsedSearch.sortOrder ?? "desc",
  };
}

export function getCampaignAdminUsersFilters(
  search: CampaignAdminUsersSearch,
): CampaignAdminUsersFilters {
  const { query, entityCui } = search;

  return {
    query,
    entityCui,
  };
}

export function hasActiveCampaignAdminUsersFilters(
  search: CampaignAdminUsersSearch,
): boolean {
  const { query, entityCui } = getCampaignAdminUsersFilters(search);

  return query !== undefined || entityCui !== undefined;
}

export function normalizeCampaignAdminEntitiesSearch(
  input: unknown,
): CampaignAdminEntitiesSearch {
  const parsedSearch = campaignAdminEntitiesRouteSearchSchema.parse(input);
  const sortBy = parsedSearch.sortBy ?? "latestInteractionAt";
  const configSortBy = parsedSearch.configSortBy ?? "updatedAt";

  return omitUndefinedValues({
    ...parsedSearch,
    tab: parsedSearch.tab ?? "overview",
    sortBy,
    sortOrder:
      parsedSearch.sortOrder ?? getDefaultCampaignAdminEntitiesSortOrder(sortBy),
    configSortBy,
    configSortOrder:
      parsedSearch.configSortOrder ??
      getDefaultCampaignAdminEntityConfigSortOrder(configSortBy),
    configLimit:
      parsedSearch.configLimit ?? DEFAULT_CAMPAIGN_ADMIN_PAGE_LIMIT,
    configCreate: parsedSearch.configCreate === true ? true : undefined,
  }) as CampaignAdminEntitiesSearch;
}

export function normalizeCampaignAdminEntityConfigSearch(
  input: unknown,
): CampaignAdminEntityConfigSearch {
  const parsedSearch = campaignAdminEntityConfigRouteSearchSchema.parse(input);
  const sortBy = parsedSearch.sortBy ?? "updatedAt";

  return omitUndefinedValues({
    ...parsedSearch,
    sortBy,
    sortOrder:
      parsedSearch.sortOrder ??
      getDefaultCampaignAdminEntityConfigSortOrder(sortBy),
    createMode: parsedSearch.createMode === true ? true : undefined,
  }) as CampaignAdminEntityConfigSearch;
}

export function normalizeCampaignAdminNotificationsSearch(
  input: unknown,
): CampaignAdminNotificationsSearch {
  const parsedSearch = campaignAdminNotificationsRouteSearchSchema.parse(input);

  return {
    ...parsedSearch,
    tab: parsedSearch.tab ?? "audit",
    sortBy: parsedSearch.sortBy ?? "createdAt",
    sortOrder: parsedSearch.sortOrder ?? "desc",
  };
}

export function normalizeCampaignAdminInstitutionThreadsSearch(
  input: unknown,
): CampaignAdminInstitutionThreadsSearch {
  const parsedSearch =
    campaignAdminInstitutionThreadsRouteSearchSchema.parse(input);

  return {
    ...parsedSearch,
    stateGroup: parsedSearch.stateGroup ?? "open",
  };
}

export function getCampaignAdminQueueFilters(
  search: CampaignAdminQueueSearch,
): CampaignAdminQueueFilters {
  const {
    limit,
    reviewSelectionKey,
    cursor,
    pageIndex,
    sortBy,
    sortOrder,
    ...filters
  } = search;
  void limit;
  void reviewSelectionKey;
  void cursor;
  void pageIndex;

  if (sortBy === undefined || isCampaignAdminUserInteractionsLocalSortKey(sortBy)) {
    return filters;
  }

  return {
    ...filters,
    sortBy,
    sortOrder,
  };
}

export function getCampaignAdminEntitiesFilters(
  search: CampaignAdminEntitiesSearch,
): CampaignAdminEntitiesFilters {
  const {
    tab,
    cursor,
    pageIndex,
    limit,
    configEntityCui,
    configBudgetPublicationDate,
    configHasBudgetPublicationDate,
    configOfficialBudgetUrl,
    configHasOfficialBudgetUrl,
    configUpdatedAtFrom,
    configUpdatedAtTo,
    configSortBy,
    configSortOrder,
    configCursor,
    configPageIndex,
    configLimit,
    selectedEntityCui,
    configCreate,
    threadsStateGroup,
    threadsThreadState,
    threadsResponseStatus,
    threadsQuery,
    threadsEntityCui,
    threadsUpdatedAtFrom,
    threadsUpdatedAtTo,
    threadsLatestResponseAtFrom,
    threadsLatestResponseAtTo,
    threadsSelectedThreadId,
    threadsCursor,
    threadsPageIndex,
    threadsLimit,
    ...filters
  } = search;
  void tab;
  void cursor;
  void pageIndex;
  void limit;
  void configEntityCui;
  void configBudgetPublicationDate;
  void configHasBudgetPublicationDate;
  void configOfficialBudgetUrl;
  void configHasOfficialBudgetUrl;
  void configUpdatedAtFrom;
  void configUpdatedAtTo;
  void configSortBy;
  void configSortOrder;
  void configCursor;
  void configPageIndex;
  void configLimit;
  void selectedEntityCui;
  void configCreate;
  void threadsStateGroup;
  void threadsThreadState;
  void threadsResponseStatus;
  void threadsQuery;
  void threadsEntityCui;
  void threadsUpdatedAtFrom;
  void threadsUpdatedAtTo;
  void threadsLatestResponseAtFrom;
  void threadsLatestResponseAtTo;
  void threadsSelectedThreadId;
  void threadsCursor;
  void threadsPageIndex;
  void threadsLimit;

  return filters;
}

export function getCampaignAdminEntityConfigFilters(
  search: CampaignAdminEntityConfigSearch,
): CampaignAdminEntityConfigFilters {
  const { selectedEntityCui, createMode, cursor, pageIndex, limit, ...filters } = search;
  void selectedEntityCui;
  void createMode;
  void cursor;
  void pageIndex;
  void limit;

  if (filters.sortBy === "stagedValues") {
    return {
      ...filters,
      sortBy: "updatedAt",
      sortOrder: filters.sortOrder ?? "desc",
    };
  }

  return filters;
}

export function getCampaignAdminEntityConfigSearchFromEntitiesSearch(
  search: CampaignAdminEntitiesSearch,
): CampaignAdminEntityConfigSearch {
  return normalizeCampaignAdminEntityConfigSearch({
    entityCui: search.configEntityCui,
    budgetPublicationDate: search.configBudgetPublicationDate,
    hasBudgetPublicationDate: search.configHasBudgetPublicationDate,
    officialBudgetUrl: search.configOfficialBudgetUrl,
    hasOfficialBudgetUrl: search.configHasOfficialBudgetUrl,
    hasPublicDebate: search.configHasPublicDebate,
    updatedAtFrom: search.configUpdatedAtFrom,
    updatedAtTo: search.configUpdatedAtTo,
    sortBy: search.configSortBy,
    sortOrder: search.configSortOrder,
    cursor: search.configCursor,
    pageIndex: search.configPageIndex,
    limit: search.configLimit ?? DEFAULT_CAMPAIGN_ADMIN_PAGE_LIMIT,
    selectedEntityCui: search.selectedEntityCui,
    createMode: search.configCreate,
  });
}

export function getCampaignAdminInstitutionThreadsSearchFromEntitiesSearch(
  search: CampaignAdminEntitiesSearch,
): CampaignAdminInstitutionThreadsSearch {
  return normalizeCampaignAdminInstitutionThreadsSearch({
    stateGroup: search.threadsStateGroup,
    threadState: search.threadsThreadState,
    responseStatus: search.threadsResponseStatus,
    query: search.threadsQuery,
    entityCui: search.threadsEntityCui,
    updatedAtFrom: search.threadsUpdatedAtFrom,
    updatedAtTo: search.threadsUpdatedAtTo,
    latestResponseAtFrom: search.threadsLatestResponseAtFrom,
    latestResponseAtTo: search.threadsLatestResponseAtTo,
    selectedThreadId: search.threadsSelectedThreadId,
    cursor: search.threadsCursor,
    pageIndex: search.threadsPageIndex,
    limit: search.threadsLimit ?? DEFAULT_CAMPAIGN_ADMIN_PAGE_LIMIT,
  });
}

export function mergeCampaignAdminEntityConfigSearchIntoEntitiesSearch(
  entitiesSearch: CampaignAdminEntitiesSearch,
  configSearch: CampaignAdminEntityConfigSearch,
): CampaignAdminEntitiesSearch {
  return normalizeCampaignAdminEntitiesSearch({
    ...entitiesSearch,
    tab: "config",
    configEntityCui: configSearch.entityCui,
    configBudgetPublicationDate: configSearch.budgetPublicationDate,
    configHasBudgetPublicationDate: configSearch.hasBudgetPublicationDate,
    configOfficialBudgetUrl: configSearch.officialBudgetUrl,
    configHasOfficialBudgetUrl: configSearch.hasOfficialBudgetUrl,
    configHasPublicDebate: configSearch.hasPublicDebate,
    configUpdatedAtFrom: configSearch.updatedAtFrom,
    configUpdatedAtTo: configSearch.updatedAtTo,
    configSortBy: configSearch.sortBy,
    configSortOrder: configSearch.sortOrder,
    configCursor: configSearch.cursor,
    configPageIndex: configSearch.pageIndex,
    configLimit: configSearch.limit,
    selectedEntityCui: configSearch.selectedEntityCui,
    configCreate: configSearch.createMode,
  });
}

export function mergeCampaignAdminInstitutionThreadsSearchIntoEntitiesSearch(
  entitiesSearch: CampaignAdminEntitiesSearch,
  threadSearch: CampaignAdminInstitutionThreadsSearch,
): CampaignAdminEntitiesSearch {
  return normalizeCampaignAdminEntitiesSearch({
    ...entitiesSearch,
    tab: "threads",
    threadsStateGroup: threadSearch.stateGroup,
    threadsThreadState: threadSearch.threadState,
    threadsResponseStatus: threadSearch.responseStatus,
    threadsQuery: threadSearch.query,
    threadsEntityCui: threadSearch.entityCui,
    threadsUpdatedAtFrom: threadSearch.updatedAtFrom,
    threadsUpdatedAtTo: threadSearch.updatedAtTo,
    threadsLatestResponseAtFrom: threadSearch.latestResponseAtFrom,
    threadsLatestResponseAtTo: threadSearch.latestResponseAtTo,
    threadsSelectedThreadId: threadSearch.selectedThreadId,
    threadsCursor: threadSearch.cursor,
    threadsPageIndex: threadSearch.pageIndex,
    threadsLimit: threadSearch.limit,
  });
}

export function getCampaignAdminEntityConfigExportFilters(
  search: CampaignAdminEntityConfigSearch & { readonly query?: string },
): CampaignAdminEntityConfigExportFilters {
  const {
    query,
    selectedEntityCui,
    cursor,
    pageIndex,
    limit,
    entityCui,
    budgetPublicationDate,
    hasBudgetPublicationDate,
    officialBudgetUrl,
    hasOfficialBudgetUrl,
    hasPublicDebate,
    updatedAtFrom,
    updatedAtTo,
    sortBy,
    sortOrder,
  } = search;
  void selectedEntityCui;
  void cursor;
  void pageIndex;
  void limit;

  return omitUndefinedValues({
    query,
    entityCui,
    budgetPublicationDate,
    hasBudgetPublicationDate,
    officialBudgetUrl,
    hasOfficialBudgetUrl,
    hasPublicDebate,
    updatedAtFrom,
    updatedAtTo,
    sortBy: sortBy === "stagedValues" ? "updatedAt" : sortBy,
    sortOrder: sortBy === "stagedValues" ? (sortOrder ?? "desc") : sortOrder,
  });
}

export function getCampaignAdminInstitutionThreadsFilters(
  search: CampaignAdminInstitutionThreadsSearch,
): CampaignAdminInstitutionThreadsFilters {
  const { selectedThreadId, cursor, pageIndex, limit, ...filters } = search;
  void selectedThreadId;
  void cursor;
  void pageIndex;
  void limit;

  return filters;
}

export function getCampaignAdminInstitutionThreadsSearchConflictCode(
  search: CampaignAdminInstitutionThreadsSearch,
): CampaignAdminInstitutionThreadsSearchConflictCode | null {
  if (search.stateGroup === "closed" && search.threadState === "started") {
    return "closed_started";
  }

  if (search.stateGroup === "closed" && search.threadState === "pending") {
    return "closed_pending";
  }

  if (search.stateGroup === "open" && search.threadState === "resolved") {
    return "open_resolved";
  }

  return null;
}

export function getCampaignAdminNotificationsAuditFilters(
  search: CampaignAdminNotificationsSearch,
): CampaignAdminNotificationsAuditFilters {
  const {
    tab,
    runNotificationType,
    runConditions,
    previewId,
    previewCursor,
    previewPageIndex,
    previewTrail,
    previewFilter,
    cursor,
    pageIndex,
    limit,
    ...filters
  } = search;
  void tab;
  void runNotificationType;
  void runConditions;
  void previewId;
  void previewCursor;
  void previewPageIndex;
  void previewTrail;
  void previewFilter;
  void cursor;
  void pageIndex;
  void limit;

  return filters;
}

export function createCampaignAdminFilterDraft(
  search: CampaignAdminQueueSearch,
): CampaignAdminFilterDraft {
  return {
    phase: search.phase ?? "",
    reviewStatus:
      search.reviewStatusMode === "all" ? "" : (search.reviewStatus ?? ""),
    interactionId: search.interactionId ?? "",
    lessonId: search.lessonId ?? "",
    entityCui: search.entityCui ?? "",
    scopeType: search.scopeType ?? "",
    payloadKind: search.payloadKind ?? "",
    submissionPath: search.submissionPath ?? "",
    userId: search.userId ?? "",
    recordKey: search.recordKey ?? "",
    recordKeyPrefix: search.recordKeyPrefix ?? "",
    submittedAtFrom: toDateInputValue(search.submittedAtFrom),
    submittedAtTo: toDateInputValue(search.submittedAtTo),
    updatedAtFrom: toDateInputValue(search.updatedAtFrom),
    updatedAtTo: toDateInputValue(search.updatedAtTo),
    hasInstitutionThread:
      search.hasInstitutionThread === true
        ? "true"
        : search.hasInstitutionThread === false
          ? "false"
          : "",
    threadPhase: search.threadPhase ?? "",
    limit: search.limit,
  };
}

export function createCampaignAdminInstitutionThreadFilterDraft(
  search: CampaignAdminInstitutionThreadsSearch,
): CampaignAdminInstitutionThreadFilterDraft {
  return {
    stateGroup: search.stateGroup ?? "open",
    threadState: search.threadState ?? "",
    responseStatus: search.responseStatus ?? "",
    query: search.query ?? "",
    entityCui: search.entityCui ?? "",
    updatedAtFrom: toDateInputValue(search.updatedAtFrom),
    updatedAtTo: toDateInputValue(search.updatedAtTo),
    latestResponseAtFrom: toDateInputValue(search.latestResponseAtFrom),
    latestResponseAtTo: toDateInputValue(search.latestResponseAtTo),
    limit: search.limit,
  };
}

export function buildCampaignAdminInstitutionThreadsSearchFromDraft(
  draft: CampaignAdminInstitutionThreadFilterDraft,
  currentSearch?: CampaignAdminInstitutionThreadsSearch,
): CampaignAdminInstitutionThreadsSearch {
  return normalizeCampaignAdminInstitutionThreadsSearch(
    omitUndefinedValues({
      stateGroup: draft.stateGroup,
      threadState: draft.threadState || undefined,
      responseStatus: draft.responseStatus || undefined,
      query: draft.query.trim() || undefined,
      entityCui: draft.entityCui.trim() || undefined,
      updatedAtFrom: toUtcRangeBoundary(draft.updatedAtFrom, "start"),
      updatedAtTo: toUtcRangeBoundary(draft.updatedAtTo, "end"),
      latestResponseAtFrom: toUtcRangeBoundary(
        draft.latestResponseAtFrom,
        "start",
      ),
      latestResponseAtTo: toUtcRangeBoundary(
        draft.latestResponseAtTo,
        "end",
      ),
      selectedThreadId: currentSearch?.selectedThreadId,
      limit: draft.limit,
    }),
  );
}

export function buildCampaignAdminQueueSearchFromDraft(
  draft: CampaignAdminFilterDraft,
  currentSearch?: CampaignAdminQueueSearch,
): CampaignAdminQueueSearch {
  return normalizeCampaignAdminQueueSearch(
    omitUndefinedValues({
      phase: draft.phase || undefined,
      reviewStatusMode: draft.reviewStatus === "" ? "all" : undefined,
      reviewStatus: draft.reviewStatus || undefined,
      interactionId: draft.interactionId || undefined,
      lessonId: draft.lessonId || undefined,
      entityCui: draft.entityCui || undefined,
      scopeType: draft.scopeType || undefined,
      payloadKind: draft.payloadKind || undefined,
      submissionPath: draft.submissionPath || undefined,
      userId: draft.userId || undefined,
      recordKey: draft.recordKey || undefined,
      recordKeyPrefix:
        draft.recordKeyPrefix.trim().length >= 16
          ? draft.recordKeyPrefix.trim()
          : undefined,
      submittedAtFrom: toUtcRangeBoundary(draft.submittedAtFrom, "start"),
      submittedAtTo: toUtcRangeBoundary(draft.submittedAtTo, "end"),
      updatedAtFrom: toUtcRangeBoundary(draft.updatedAtFrom, "start"),
      updatedAtTo: toUtcRangeBoundary(draft.updatedAtTo, "end"),
      hasInstitutionThread:
        draft.hasInstitutionThread === ""
          ? undefined
          : draft.hasInstitutionThread === "true",
      threadPhase: draft.threadPhase || undefined,
      sortBy: currentSearch?.sortBy,
      sortOrder: currentSearch?.sortOrder,
      limit: draft.limit,
    }),
  );
}

export function isCampaignAdminFilterDraftEqual(
  left: CampaignAdminQueueSearch,
  right: CampaignAdminQueueSearch,
): boolean {
  return createSearchSignature(left) === createSearchSignature(right);
}

export function createEmptyCampaignAdminQueueSearch(
  limit = DEFAULT_CAMPAIGN_ADMIN_PAGE_LIMIT,
  currentSearch?: CampaignAdminQueueSearch,
): CampaignAdminQueueSearch {
  return normalizeCampaignAdminQueueSearch(
    omitUndefinedValues({
      reviewStatusMode: undefined,
      reviewStatus: "pending",
      sortBy: currentSearch?.sortBy,
      sortOrder: currentSearch?.sortOrder,
      limit,
    }),
  );
}

export function createCampaignAdminInstitutionThreadsPaginationSignature(
  search: CampaignAdminInstitutionThreadsSearch,
): string {
  const {
    selectedThreadId,
    cursor,
    pageIndex,
    ...searchWithoutPagination
  } = search;
  void selectedThreadId;
  void cursor;
  void pageIndex;

  return JSON.stringify(searchWithoutPagination);
}

export function createCampaignAdminNotificationsPaginationSignature(
  search: CampaignAdminNotificationsSearch,
): string {
  const {
    runNotificationType,
    runConditions,
    previewId,
    previewCursor,
    previewPageIndex,
    previewTrail,
    previewFilter,
    cursor,
    pageIndex,
    ...searchWithoutPagination
  } = search;
  void runNotificationType;
  void runConditions;
  void previewId;
  void previewCursor;
  void previewPageIndex;
  void previewTrail;
  void previewFilter;
  void cursor;
  void pageIndex;

  return JSON.stringify(searchWithoutPagination);
}

export function createCampaignAdminEntitiesPaginationSignature(
  search: CampaignAdminEntitiesSearch,
): string {
  const {
    cursor,
    pageIndex,
    configCursor,
    configPageIndex,
    selectedEntityCui,
    configCreate,
    ...searchWithoutPagination
  } = search;
  void cursor;
  void pageIndex;
  void configCursor;
  void configPageIndex;
  void selectedEntityCui;
  void configCreate;

  return JSON.stringify(searchWithoutPagination);
}

export function createCampaignAdminEntityConfigPaginationSignature(
  search: CampaignAdminEntityConfigSearch,
): string {
  const {
    selectedEntityCui,
    createMode,
    cursor,
    pageIndex,
    ...searchWithoutPagination
  } =
    search;
  void selectedEntityCui;
  void createMode;
  void cursor;
  void pageIndex;

  return JSON.stringify(searchWithoutPagination);
}

export function createEmptyCampaignAdminNotificationsSearch(input?: {
  readonly tab?: CampaignAdminNotificationsTab;
  readonly limit?: number;
  readonly currentSearch?: CampaignAdminNotificationsSearch;
}): CampaignAdminNotificationsSearch {
  return normalizeCampaignAdminNotificationsSearch(
    omitUndefinedValues({
      tab: input?.tab ?? input?.currentSearch?.tab ?? "audit",
      sortBy: input?.currentSearch?.sortBy,
      sortOrder: input?.currentSearch?.sortOrder,
      runNotificationType: input?.currentSearch?.runNotificationType,
      runConditions: input?.currentSearch?.runConditions,
      previewId: input?.currentSearch?.previewId,
      previewCursor: input?.currentSearch?.previewCursor,
      previewPageIndex: input?.currentSearch?.previewPageIndex,
      previewTrail: input?.currentSearch?.previewTrail,
      previewFilter: input?.currentSearch?.previewFilter,
      limit: input?.limit ?? input?.currentSearch?.limit,
    }),
  );
}

export function createEmptyCampaignAdminEntitiesSearch(input?: {
  readonly limit?: number;
  readonly currentSearch?: CampaignAdminEntitiesSearch;
}): CampaignAdminEntitiesSearch {
  return normalizeCampaignAdminEntitiesSearch(
    omitUndefinedValues({
      tab: input?.currentSearch?.tab,
      sortBy: input?.currentSearch?.sortBy,
      sortOrder: input?.currentSearch?.sortOrder,
      limit: input?.limit ?? input?.currentSearch?.limit,
      configSortBy: input?.currentSearch?.configSortBy,
      configSortOrder: input?.currentSearch?.configSortOrder,
      configLimit: input?.currentSearch?.configLimit,
    }),
  );
}

export function createEmptyCampaignAdminEntityConfigSearch(input?: {
  readonly limit?: number;
  readonly currentSearch?: CampaignAdminEntityConfigSearch;
}): CampaignAdminEntityConfigSearch {
  return normalizeCampaignAdminEntityConfigSearch(
    omitUndefinedValues({
      sortBy: input?.currentSearch?.sortBy,
      sortOrder: input?.currentSearch?.sortOrder,
      limit: input?.limit ?? input?.currentSearch?.limit,
    }),
  );
}

export function createEmptyCampaignAdminInstitutionThreadsSearch(input?: {
  readonly limit?: number;
  readonly currentSearch?: CampaignAdminInstitutionThreadsSearch;
}): CampaignAdminInstitutionThreadsSearch {
  return normalizeCampaignAdminInstitutionThreadsSearch({
    stateGroup: "open",
    limit: input?.limit ?? input?.currentSearch?.limit,
  });
}
