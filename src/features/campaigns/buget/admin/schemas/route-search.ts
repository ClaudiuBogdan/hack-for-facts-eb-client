import { z } from "zod";
// The admin routes' search schemas are built on first use: the route tree, which
// every page loads, imports them (docs/route-contracts.md).
import { lazySchema, type LazyOutput } from "@/lib/route-contract";
import { DEFAULT_CAMPAIGN_ADMIN_PAGE_LIMIT } from "../route-defaults";
import {
  campaignAdminEntityNotificationTypeValues,
  campaignAdminEntityConfigSortKeyValues,
  campaignAdminInstitutionThreadResponseStatusValues,
  campaignAdminInstitutionThreadStateGroupValues,
  campaignAdminInstitutionThreadStateValues,
  campaignAdminEntitiesSortKeyValues,
  campaignAdminNotificationEventTypeValues,
  campaignAdminNotificationsTabValues,
  campaignAdminNotificationSortKeyValues,
  campaignAdminNotificationSourceValues,
  campaignAdminNotificationStatusValues,
  campaignAdminPayloadKindValues,
  campaignAdminPhaseValues,
  campaignAdminReviewStatusValues,
  campaignAdminScopeTypeValues,
  campaignAdminSubmissionPathValues,
  campaignAdminThreadPhaseValues,
  type CampaignAdminNotificationsTab,
  type CampaignAdminNotificationSortKey,
  campaignAdminUsersSortKeyValues,
  campaignAdminUserInteractionsSortKeyValues,
  type CampaignAdminEntityConfigSortKey,
  type CampaignAdminEntitiesSortKey,
  type CampaignAdminUserInteractionsSortKey,
  type CampaignAdminUsersSortKey,
} from "../types";

const campaignAdminUserInteractionsSortKeySet = new Set<string>(
  campaignAdminUserInteractionsSortKeyValues,
);

const campaignAdminUsersSortKeySet = new Set<string>(
  campaignAdminUsersSortKeyValues,
);

const campaignAdminEntitiesSortKeySet = new Set<string>(
  campaignAdminEntitiesSortKeyValues,
);

const campaignAdminEntityConfigSortKeySet = new Set<string>(
  campaignAdminEntityConfigSortKeyValues,
);

const campaignAdminEntityNotificationTypeSet = new Set<string>(
  campaignAdminEntityNotificationTypeValues,
);

const campaignAdminNotificationSortKeySet = new Set<string>(
  campaignAdminNotificationSortKeyValues,
);

function toTrimmedOptionalString(value: unknown): string | undefined {
  if (typeof value !== "string") {
    return undefined;
  }

  const trimmedValue = value.trim();
  return trimmedValue.length > 0 ? trimmedValue : undefined;
}

function toOptionalEntityCui(value: unknown): string | undefined {
  const trimmedValue = toTrimmedOptionalString(value);
  if (trimmedValue === undefined) {
    return undefined;
  }

  const maybeUnquoted =
    (trimmedValue.startsWith('"') && trimmedValue.endsWith('"')) ||
    (trimmedValue.startsWith("'") && trimmedValue.endsWith("'"))
      ? trimmedValue.slice(1, -1).trim()
      : trimmedValue;

  return maybeUnquoted.length > 0 ? maybeUnquoted : undefined;
}

function toOptionalBoolean(value: unknown): boolean | undefined {
  if (typeof value === "boolean") {
    return value;
  }

  if (value === "true") {
    return true;
  }

  if (value === "false") {
    return false;
  }

  return undefined;
}

function toOptionalLimit(value: unknown): number | undefined {
  if (typeof value === "number" && Number.isFinite(value)) {
    return value;
  }

  if (typeof value === "string" && value.trim().length > 0) {
    const parsedValue = Number(value);
    if (Number.isFinite(parsedValue)) {
      return parsedValue;
    }
  }

  return undefined;
}

function toOptionalPositiveInt(value: unknown): number | undefined {
  if (typeof value === "number" && Number.isFinite(value)) {
    return value;
  }

  if (typeof value === "string" && value.trim().length > 0) {
    const parsedValue = Number(value);
    if (Number.isFinite(parsedValue)) {
      return parsedValue;
    }
  }

  return undefined;
}

function toOptionalIsoDateTime(value: unknown): string | undefined {
  const nextValue = toTrimmedOptionalString(value);
  if (nextValue === undefined) {
    return undefined;
  }

  return nextValue;
}

function toOptionalCampaignAdminUserInteractionsSortKey(
  value: unknown,
): CampaignAdminUserInteractionsSortKey | undefined {
  const nextValue = toTrimmedOptionalString(value);
  if (nextValue === undefined) {
    return undefined;
  }

  if (nextValue === "latestUpdatedAt") {
    return "updatedAt";
  }

  return campaignAdminUserInteractionsSortKeySet.has(nextValue)
    ? (nextValue as CampaignAdminUserInteractionsSortKey)
    : undefined;
}

function toOptionalCampaignAdminUsersSortKey(
  value: unknown,
): CampaignAdminUsersSortKey | undefined {
  const nextValue = toTrimmedOptionalString(value);
  if (nextValue === undefined) {
    return undefined;
  }

  if (nextValue === "updatedAt") {
    return "latestUpdatedAt";
  }

  return campaignAdminUsersSortKeySet.has(nextValue)
    ? (nextValue as CampaignAdminUsersSortKey)
    : undefined;
}

function toOptionalCampaignAdminEntitiesSortKey(
  value: unknown,
): CampaignAdminEntitiesSortKey | undefined {
  const nextValue = toTrimmedOptionalString(value);
  if (nextValue === undefined) {
    return undefined;
  }

  return campaignAdminEntitiesSortKeySet.has(nextValue)
    ? (nextValue as CampaignAdminEntitiesSortKey)
    : undefined;
}

function toOptionalCampaignAdminEntityConfigSortKey(
  value: unknown,
): CampaignAdminEntityConfigSortKey | undefined {
  const nextValue = toTrimmedOptionalString(value);
  if (nextValue === undefined) {
    return undefined;
  }

  return campaignAdminEntityConfigSortKeySet.has(nextValue)
    ? (nextValue as CampaignAdminEntityConfigSortKey)
    : undefined;
}

function toOptionalCampaignAdminEntityNotificationType(
  value: unknown,
) {
  const nextValue = toTrimmedOptionalString(value);
  if (nextValue === undefined) {
    return undefined;
  }

  return campaignAdminEntityNotificationTypeSet.has(nextValue)
    ? nextValue
    : undefined;
}

function toOptionalCampaignAdminNotificationsTab(
  value: unknown,
): CampaignAdminNotificationsTab | undefined {
  const nextValue = toTrimmedOptionalString(value);
  if (nextValue === undefined) {
    return undefined;
  }

  const normalizedValue = nextValue === "triggers" ? "run" : nextValue;

  return campaignAdminNotificationsTabValues.includes(
    normalizedValue as CampaignAdminNotificationsTab,
  )
    ? (normalizedValue as CampaignAdminNotificationsTab)
    : undefined;
}

function toOptionalCampaignAdminNotificationSortKey(
  value: unknown,
): CampaignAdminNotificationSortKey | undefined {
  const nextValue = toTrimmedOptionalString(value);
  if (nextValue === undefined) {
    return undefined;
  }

  return campaignAdminNotificationSortKeySet.has(nextValue)
    ? (nextValue as CampaignAdminNotificationSortKey)
    : undefined;
}

export const campaignAdminUserInteractionsRouteSearchSchema = lazySchema(() =>
  z.object({
  phase: z.preprocess(
    toTrimmedOptionalString,
    z.enum(campaignAdminPhaseValues).optional(),
  ),
  reviewStatusMode: z.preprocess(
    toTrimmedOptionalString,
    z.enum(["all"]).optional(),
  ),
  reviewStatus: z.preprocess(
    toTrimmedOptionalString,
    z.enum(campaignAdminReviewStatusValues).optional(),
  ),
  interactionId: z.preprocess(
    toTrimmedOptionalString,
    z.string().min(1).optional(),
  ),
  lessonId: z.preprocess(toTrimmedOptionalString, z.string().min(1).optional()),
  entityCui: z.preprocess(
    toOptionalEntityCui,
    z.string().min(1).optional(),
  ),
  scopeType: z.preprocess(
    toTrimmedOptionalString,
    z.enum(campaignAdminScopeTypeValues).optional(),
  ),
  payloadKind: z.preprocess(
    toTrimmedOptionalString,
    z.enum(campaignAdminPayloadKindValues).optional(),
  ),
  submissionPath: z.preprocess(
    toTrimmedOptionalString,
    z.enum(campaignAdminSubmissionPathValues).optional(),
  ),
  userId: z.preprocess(toTrimmedOptionalString, z.string().min(1).optional()),
  recordKey: z.preprocess(
    toTrimmedOptionalString,
    z.string().min(1).optional(),
  ),
  recordKeyPrefix: z.preprocess((value) => {
    const nextValue = toTrimmedOptionalString(value);
    if (nextValue === undefined || nextValue.length < 16) {
      return undefined;
    }

    return nextValue;
  }, z.string().min(16).optional()),
  submittedAtFrom: z.preprocess(
    toOptionalIsoDateTime,
    z.string().datetime().optional(),
  ),
  submittedAtTo: z.preprocess(
    toOptionalIsoDateTime,
    z.string().datetime().optional(),
  ),
  updatedAtFrom: z.preprocess(
    toOptionalIsoDateTime,
    z.string().datetime().optional(),
  ),
  updatedAtTo: z.preprocess(
    toOptionalIsoDateTime,
    z.string().datetime().optional(),
  ),
  hasInstitutionThread: z.preprocess(toOptionalBoolean, z.boolean().optional()),
  threadPhase: z.preprocess(
    toTrimmedOptionalString,
    z.enum(campaignAdminThreadPhaseValues).optional(),
  ),
  sortBy: z.preprocess(
    toOptionalCampaignAdminUserInteractionsSortKey,
    z.enum(campaignAdminUserInteractionsSortKeyValues).optional(),
  ),
  sortOrder: z.preprocess(
    toTrimmedOptionalString,
    z.enum(["asc", "desc"]).optional(),
  ),
  reviewSelectionKey: z.preprocess(
    toTrimmedOptionalString,
    z.string().min(1).optional(),
  ),
  cursor: z.preprocess(toTrimmedOptionalString, z.string().min(1).optional()),
  pageIndex: z.preprocess(
    toOptionalPositiveInt,
    z.number().int().min(1).optional(),
  ),
  limit: z
    .preprocess(toOptionalLimit, z.number().int().min(1).max(100).optional())
    .transform((value) => value ?? DEFAULT_CAMPAIGN_ADMIN_PAGE_LIMIT),
}),
);

export const campaignAdminUserPageRouteSearchSchema = lazySchema(() =>
  campaignAdminUserInteractionsRouteSearchSchema
    .schema()
    .omit({
      phase: true,
      reviewStatusMode: true,
      userId: true,
      cursor: true,
      pageIndex: true,
      limit: true,
    })
    .extend({
      workspaceTab: z.preprocess(
        toTrimmedOptionalString,
        z.enum(["interactions", "notifications"]).optional(),
      ),
    }),
);

export const campaignAdminUsersRouteSearchSchema = lazySchema(() =>
  z.object({
  query: z.preprocess(toTrimmedOptionalString, z.string().min(1).optional()),
  entityCui: z.preprocess(
    toOptionalEntityCui,
    z.string().min(1).optional(),
  ),
  sortBy: z.preprocess(
    toOptionalCampaignAdminUsersSortKey,
    z.enum(campaignAdminUsersSortKeyValues).optional(),
  ),
  sortOrder: z.preprocess(
    toTrimmedOptionalString,
    z.enum(["asc", "desc"]).optional(),
  ),
  cursor: z.preprocess(toTrimmedOptionalString, z.string().min(1).optional()),
  pageIndex: z.preprocess(
    toOptionalPositiveInt,
    z.number().int().min(1).optional(),
  ),
  limit: z
    .preprocess(toOptionalLimit, z.number().int().min(1).max(100).optional())
    .transform((value) => value ?? DEFAULT_CAMPAIGN_ADMIN_PAGE_LIMIT),
}),
);

export const campaignAdminEntitiesRouteSearchSchema = lazySchema(() =>
  z.object({
  tab: z.preprocess(
    toTrimmedOptionalString,
    z
      .enum([
        "overview",
        "users",
        "notifications",
        "interactions",
        "threads",
        "config",
      ])
      .optional(),
  ),
  query: z.preprocess(toTrimmedOptionalString, z.string().min(1).optional()),
  interactionId: z.preprocess(
    toTrimmedOptionalString,
    z.string().min(1).optional(),
  ),
  hasPendingReviews: z.preprocess(toOptionalBoolean, z.boolean().optional()),
  hasSubscribers: z.preprocess(toOptionalBoolean, z.boolean().optional()),
  hasNotificationActivity: z.preprocess(
    toOptionalBoolean,
    z.boolean().optional(),
  ),
  hasFailedNotifications: z.preprocess(
    toOptionalBoolean,
    z.boolean().optional(),
  ),
  latestNotificationType: z.preprocess(
    toOptionalCampaignAdminEntityNotificationType,
    z.enum(campaignAdminEntityNotificationTypeValues).optional(),
  ),
  latestNotificationStatus: z.preprocess(
    toTrimmedOptionalString,
    z.enum(campaignAdminNotificationStatusValues).optional(),
  ),
  sortBy: z.preprocess(
    toOptionalCampaignAdminEntitiesSortKey,
    z.enum(campaignAdminEntitiesSortKeyValues).optional(),
  ),
  sortOrder: z.preprocess(
    toTrimmedOptionalString,
    z.enum(["asc", "desc"]).optional(),
  ),
  cursor: z.preprocess(toTrimmedOptionalString, z.string().min(1).optional()),
  pageIndex: z.preprocess(
    toOptionalPositiveInt,
    z.number().int().min(1).optional(),
  ),
  limit: z
    .preprocess(toOptionalLimit, z.number().int().min(1).max(100).optional())
    .transform((value) => value ?? DEFAULT_CAMPAIGN_ADMIN_PAGE_LIMIT),
  configEntityCui: z.preprocess(
    toOptionalEntityCui,
    z.string().min(1).optional(),
  ),
  configBudgetPublicationDate: z.preprocess(
    toTrimmedOptionalString,
    z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  ),
  configHasBudgetPublicationDate: z.preprocess(
    toOptionalBoolean,
    z.boolean().optional(),
  ),
  configOfficialBudgetUrl: z.preprocess(
    toTrimmedOptionalString,
    z.string().min(1).optional(),
  ),
  configHasOfficialBudgetUrl: z.preprocess(
    toOptionalBoolean,
    z.boolean().optional(),
  ),
  configHasPublicDebate: z.preprocess(
    toOptionalBoolean,
    z.boolean().optional(),
  ),
  configUpdatedAtFrom: z.preprocess(
    toOptionalIsoDateTime,
    z.string().datetime().optional(),
  ),
  configUpdatedAtTo: z.preprocess(
    toOptionalIsoDateTime,
    z.string().datetime().optional(),
  ),
  configSortBy: z.preprocess(
    toOptionalCampaignAdminEntityConfigSortKey,
    z.enum(campaignAdminEntityConfigSortKeyValues).optional(),
  ),
  configSortOrder: z.preprocess(
    toTrimmedOptionalString,
    z.enum(["asc", "desc"]).optional(),
  ),
  configCursor: z.preprocess(
    toTrimmedOptionalString,
    z.string().min(1).optional(),
  ),
  configPageIndex: z.preprocess(
    toOptionalPositiveInt,
    z.number().int().min(1).optional(),
  ),
  configLimit: z.preprocess(
    toOptionalLimit,
    z.number().int().min(1).max(500).optional(),
  ),
  selectedEntityCui: z.preprocess(
    toOptionalEntityCui,
    z.string().min(1).optional(),
  ),
  configCreate: z.preprocess(toOptionalBoolean, z.boolean().optional()),
  threadsStateGroup: z.preprocess(
    toTrimmedOptionalString,
    z.enum(campaignAdminInstitutionThreadStateGroupValues).optional(),
  ),
  threadsThreadState: z.preprocess(
    toTrimmedOptionalString,
    z.enum(campaignAdminInstitutionThreadStateValues).optional(),
  ),
  threadsResponseStatus: z.preprocess(
    toTrimmedOptionalString,
    z.enum(campaignAdminInstitutionThreadResponseStatusValues).optional(),
  ),
  threadsQuery: z.preprocess(
    toTrimmedOptionalString,
    z.string().min(1).optional(),
  ),
  threadsEntityCui: z.preprocess(
    toOptionalEntityCui,
    z.string().min(1).optional(),
  ),
  threadsUpdatedAtFrom: z.preprocess(
    toOptionalIsoDateTime,
    z.string().datetime().optional(),
  ),
  threadsUpdatedAtTo: z.preprocess(
    toOptionalIsoDateTime,
    z.string().datetime().optional(),
  ),
  threadsLatestResponseAtFrom: z.preprocess(
    toOptionalIsoDateTime,
    z.string().datetime().optional(),
  ),
  threadsLatestResponseAtTo: z.preprocess(
    toOptionalIsoDateTime,
    z.string().datetime().optional(),
  ),
  threadsSelectedThreadId: z.preprocess(
    toTrimmedOptionalString,
    z.string().min(1).optional(),
  ),
  threadsCursor: z.preprocess(
    toTrimmedOptionalString,
    z.string().min(1).optional(),
  ),
  threadsPageIndex: z.preprocess(
    toOptionalPositiveInt,
    z.number().int().min(1).optional(),
  ),
  threadsLimit: z.preprocess(
    toOptionalLimit,
    z.number().int().min(1).max(100).optional(),
  ),
}),
);

export const campaignAdminEntityConfigRouteSearchSchema = lazySchema(() =>
  z.object({
  entityCui: z.preprocess(toOptionalEntityCui, z.string().min(1).optional()),
  budgetPublicationDate: z.preprocess(
    toTrimmedOptionalString,
    z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  ),
  hasBudgetPublicationDate: z.preprocess(
    toOptionalBoolean,
    z.boolean().optional(),
  ),
  officialBudgetUrl: z.preprocess(
    toTrimmedOptionalString,
    z.string().min(1).optional(),
  ),
  hasOfficialBudgetUrl: z.preprocess(
    toOptionalBoolean,
    z.boolean().optional(),
  ),
  hasPublicDebate: z.preprocess(
    toOptionalBoolean,
    z.boolean().optional(),
  ),
  updatedAtFrom: z.preprocess(
    toOptionalIsoDateTime,
    z.string().datetime().optional(),
  ),
  updatedAtTo: z.preprocess(
    toOptionalIsoDateTime,
    z.string().datetime().optional(),
  ),
  sortBy: z.preprocess(
    toOptionalCampaignAdminEntityConfigSortKey,
    z.enum(campaignAdminEntityConfigSortKeyValues).optional(),
  ),
  sortOrder: z.preprocess(
    toTrimmedOptionalString,
    z.enum(["asc", "desc"]).optional(),
  ),
  cursor: z.preprocess(toTrimmedOptionalString, z.string().min(1).optional()),
  pageIndex: z.preprocess(
    toOptionalPositiveInt,
    z.number().int().min(1).optional(),
  ),
  limit: z
    .preprocess(toOptionalLimit, z.number().int().min(1).max(500).optional())
    .transform((value) => value ?? DEFAULT_CAMPAIGN_ADMIN_PAGE_LIMIT),
  selectedEntityCui: z.preprocess(
    toOptionalEntityCui,
    z.string().min(1).optional(),
  ),
  createMode: z.preprocess(toOptionalBoolean, z.boolean().optional()),
}),
);

export const campaignAdminNotificationsRouteSearchSchema = lazySchema(() =>
  z.object({
  tab: z.preprocess(
    toOptionalCampaignAdminNotificationsTab,
    z.enum(campaignAdminNotificationsTabValues).optional(),
  ),
  notificationType: z.preprocess(
    toTrimmedOptionalString,
    z.string().min(1).optional(),
  ),
  templateId: z.preprocess(
    toTrimmedOptionalString,
    z.string().min(1).optional(),
  ),
  userId: z.preprocess(toTrimmedOptionalString, z.string().min(1).optional()),
  status: z.preprocess(
    toTrimmedOptionalString,
    z.enum(campaignAdminNotificationStatusValues).optional(),
  ),
  eventType: z.preprocess(
    toTrimmedOptionalString,
    z.enum(campaignAdminNotificationEventTypeValues).optional(),
  ),
  entityCui: z.preprocess(
    toOptionalEntityCui,
    z.string().min(1).optional(),
  ),
  threadId: z.preprocess(toTrimmedOptionalString, z.string().min(1).optional()),
  source: z.preprocess(
    toTrimmedOptionalString,
    z.enum(campaignAdminNotificationSourceValues).optional(),
  ),
  sortBy: z.preprocess(
    toOptionalCampaignAdminNotificationSortKey,
    z.enum(campaignAdminNotificationSortKeyValues).optional(),
  ),
  sortOrder: z.preprocess(
    toTrimmedOptionalString,
    z.enum(["asc", "desc"]).optional(),
  ),
  runNotificationType: z.preprocess(
    toTrimmedOptionalString,
    z.string().min(1).optional(),
  ),
  runConditions: z.preprocess(
    toTrimmedOptionalString,
    z.string().min(1).optional(),
  ),
  previewId: z.preprocess(
    toTrimmedOptionalString,
    z.string().min(1).optional(),
  ),
  previewCursor: z.preprocess(
    toTrimmedOptionalString,
    z.string().min(1).optional(),
  ),
  previewPageIndex: z.preprocess(
    toOptionalPositiveInt,
    z.number().int().min(1).optional(),
  ),
  previewTrail: z.preprocess(
    toTrimmedOptionalString,
    z.string().min(1).optional(),
  ),
  previewFilter: z.preprocess(
    toTrimmedOptionalString,
    z.enum(["all", "ready", "already_sent", "not_ready"]).optional(),
  ),
  cursor: z.preprocess(toTrimmedOptionalString, z.string().min(1).optional()),
  pageIndex: z.preprocess(
    toOptionalPositiveInt,
    z.number().int().min(1).optional(),
  ),
  limit: z
    .preprocess(toOptionalLimit, z.number().int().min(1).max(100).optional())
    .transform((value) => value ?? DEFAULT_CAMPAIGN_ADMIN_PAGE_LIMIT),
}),
);

export const campaignAdminInstitutionThreadsRouteSearchSchema = lazySchema(() =>
  z.object({
  stateGroup: z.preprocess(
    toTrimmedOptionalString,
    z.enum(campaignAdminInstitutionThreadStateGroupValues).optional(),
  ),
  threadState: z.preprocess(
    toTrimmedOptionalString,
    z.enum(campaignAdminInstitutionThreadStateValues).optional(),
  ),
  responseStatus: z.preprocess(
    toTrimmedOptionalString,
    z.enum(campaignAdminInstitutionThreadResponseStatusValues).optional(),
  ),
  query: z.preprocess(toTrimmedOptionalString, z.string().min(1).optional()),
  entityCui: z.preprocess(
    toOptionalEntityCui,
    z.string().min(1).optional(),
  ),
  updatedAtFrom: z.preprocess(
    toOptionalIsoDateTime,
    z.string().datetime().optional(),
  ),
  updatedAtTo: z.preprocess(
    toOptionalIsoDateTime,
    z.string().datetime().optional(),
  ),
  latestResponseAtFrom: z.preprocess(
    toOptionalIsoDateTime,
    z.string().datetime().optional(),
  ),
  latestResponseAtTo: z.preprocess(
    toOptionalIsoDateTime,
    z.string().datetime().optional(),
  ),
  selectedThreadId: z.preprocess(
    toTrimmedOptionalString,
    z.string().min(1).optional(),
  ),
  cursor: z.preprocess(toTrimmedOptionalString, z.string().min(1).optional()),
  pageIndex: z.preprocess(
    toOptionalPositiveInt,
    z.number().int().min(1).optional(),
  ),
  limit: z
    .preprocess(toOptionalLimit, z.number().int().min(1).max(100).optional())
    .transform((value) => value ?? DEFAULT_CAMPAIGN_ADMIN_PAGE_LIMIT),
}),
);

export type CampaignAdminRouteSearch = LazyOutput<typeof campaignAdminUserInteractionsRouteSearchSchema>;

export type CampaignAdminUserPageRouteSearch = LazyOutput<typeof campaignAdminUserPageRouteSearchSchema>;

export type CampaignAdminUsersRouteSearch = LazyOutput<typeof campaignAdminUsersRouteSearchSchema>;

export type CampaignAdminEntitiesRouteSearch = LazyOutput<typeof campaignAdminEntitiesRouteSearchSchema>;
export type CampaignAdminEntityConfigRouteSearch = LazyOutput<typeof campaignAdminEntityConfigRouteSearchSchema>;

export type CampaignAdminNotificationsRouteSearch = LazyOutput<typeof campaignAdminNotificationsRouteSearchSchema>;

export type CampaignAdminInstitutionThreadsRouteSearch = LazyOutput<typeof campaignAdminInstitutionThreadsRouteSearchSchema>;
