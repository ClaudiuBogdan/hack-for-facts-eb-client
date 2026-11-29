import { useEffect, useRef } from "react";
import { withoutProcurementPartyCodes } from "@/lib/privacy/procurement-party-codes";
import { withoutSearchTerms } from "@/lib/privacy/search-terms";
import type { PostHog } from "posthog-js";
import { useLocation } from "@tanstack/react-router";
import { env } from "@/config/env";
import { quietImport } from "@/lib/quiet-chunk-load";
import { hasAnalyticsConsent } from "@/lib/consent";
import {
  sanitizeJusticeEventProperties,
  sanitizeJusticeTelemetryValue,
  sanitizeJusticeUrlFragment,
} from "@/lib/privacy/sensitive-route-sanitizer";
import type { AnalyticsFilterType } from "@/schemas/charts";
import { TELEMETRY_OFF } from "@/lib/telemetry-switch";

/** Centralized, consent-aware analytics helpers (PostHog). */
const EVENTS = {
  EntitySearchPerformed: "entity_search_performed",
  EntitySearchSelected: "entity_search_selected",
  EntityViewOpened: "entity_view_opened",
  EntityViewChanged: "entity_view_changed",

  ChartsBackupExported: "charts_backup_exported",
  ChartsBackupImported: "charts_backup_imported",

  ChartCreated: "chart_created",
  ChartOpened: "chart_opened",
  ChartUpdated: "chart_updated",
  ChartDuplicated: "chart_duplicated",
  ChartViewChanged: "chart_view_changed",
  ChartFavoritedToggled: "chart_favorited_toggled",
  ChartDeleted: "chart_deleted",
  ChartCategoryToggled: "chart_category_toggled",

  ChartSeriesAdded: "chart_series_added",
  ChartSeriesDeleted: "chart_series_deleted",
  ChartSeriesDuplicated: "chart_series_duplicated",
  ChartSeriesReordered: "chart_series_reordered",
  ChartSeriesEnabledAll: "chart_series_enabled_all",
  ChartSeriesDisabledAll: "chart_series_disabled_all",

  ChartUndoPerformed: "chart_undo_performed",
  ChartRedoPerformed: "chart_redo_performed",

  ChartAnnotationAdded: "chart_annotation_added",
  ChartAnnotationDeleted: "chart_annotation_deleted",
  ChartAnnotationUpdated: "chart_annotation_updated",
  ChartAnnotationDuplicated: "chart_annotation_duplicated",

  AlertCreated: "alert_created",
  AlertCreateStarted: "alert_create_started",
  AlertCloned: "alert_cloned",
  AlertUpdated: "alert_updated",
  AlertDeleted: "alert_deleted",
  AlertOpened: "alert_opened",
  AlertViewChanged: "alert_view_changed",

  MapFeatureClicked: "map_feature_clicked",
  MapFilterChanged: "map_filter_changed",
  MapActiveViewChanged: "map_active_view_changed",
  MapViewTypeChanged: "map_view_type_changed",
  AdvancedMapAnalyticsLegacyEditorUrlMigrated:
    "advanced_map_analytics_legacy_editor_url_migrated",
  AdvancedMapAnalyticsLegacyCloneStateUsed:
    "advanced_map_analytics_legacy_clone_state_used",
  AdvancedMapAnalyticsCloneHandoffUsed:
    "advanced_map_analytics_clone_handoff_used",
  AdvancedMapAnalyticsStorageFallbackTriggered:
    "advanced_map_analytics_storage_fallback_triggered",

  CampaignEntitySelectorOpened: "campaign_entity_selector_opened",
  CampaignEntityMapSelectorOpened: "campaign_entity_map_selector_opened",
  CampaignEntitySelected: "campaign_entity_selected",
  CampaignEntitySelectedFromSearch: "campaign_entity_selected_from_search",
  CampaignEntitySelectedFromMap: "campaign_entity_selected_from_map",
  CampaignEntitySelectionChanged: "campaign_entity_selection_changed",
  CampaignPrincipalEntityRecovered: "campaign_principal_entity_recovered",
  CampaignPrincipalEntityRecoveryFailedRedirectLanding: "campaign_principal_entity_recovery_failed_redirect_landing",
  CampaignLandingCtaToSearchClicked: "campaign_landing_cta_to_search_clicked",

  EntityAnalyticsFilterChanged: "entity_analytics_filter_changed",
  EntityAnalyticsFilterReset: "entity_analytics_filter_reset",
  EntityAnalyticsViewChanged: "entity_analytics_view_changed",
  EntityAnalyticsSortChanged: "entity_analytics_sort_changed",
  EntityAnalyticsPaginationChanged: "entity_analytics_pagination_changed",
  EntityAnalyticsExportCsv: "entity_analytics_export_csv",

  ErrorOccurred: "error_occurred",

  CookieConsentChanged: "cookie_consent_changed",
  LanguageChanged: "language_changed",
  DefaultLanguage: "default_language",
} as const;

export type AnalyticsEventName = typeof EVENTS[keyof typeof EVENTS];

const isBrowser = typeof window !== "undefined";
let posthogInitialized = false;
let posthogLoad: Promise<PostHog> | null = null;

/**
 * Runs `send` with PostHog once its SDK is loaded and initialised. The SDK is
 * a chunk of its own, fetched on the first event a consenting visitor sends:
 * a static import shipped it to every visitor before hydration, consent or
 * not (2026-10-27 audit, PERF-011). Consent is checked again when it arrives.
 */
function withPostHog(send: (posthog: PostHog) => void): void {
  // Quietly: a failed analytics chunk loses the event, never reloads the page.
  posthogLoad ??= quietImport(() => import("posthog-js")).then((module) => module.default);
  posthogLoad.then(
    (posthog) => {
      try {
        if (!isAnalyticsEnabled()) return;
        ensurePostHogInitialized(posthog);
        if (!posthogInitialized) return;
        send(posthog);
      } catch {
        // silent, as every analytics call is
      }
    },
    () => {
      // The chunk did not load: drop this event, and let a later one retry.
      posthogLoad = null;
    },
  );
}

type PostHogRequest = { url?: unknown; data?: unknown; fireCallbackOnDrop?: boolean; callback?: (response: { statusCode: number }) => void };

/**
 * Every request PostHog sends, scrubbed at the one point all of them pass
 * (`_send_request`: events, retries and `sendBeacon`, and what never meets
 * `before_send` — its logs, which remote config can turn on, carry the page URL;
 * its conversations widget sends `current_url`). TEL-001, the principle of the
 * Sentry transport: the body and the URL go through the shared telemetry
 * sanitizer; a body it cannot read is not sent. `_send_request` is the SDK's
 * internal method (posthog-js 1.408); if it is ever missing, PostHog is not
 * started at all — fail closed.
 */
export function guardPostHogRequests(posthog: PostHog): void {
  const instance = posthog as unknown as { _send_request?: (options: PostHogRequest) => void };
  const send = instance._send_request;
  if (typeof send !== "function") throw new Error("PostHog request layer not found: analytics stays off (TEL-001).");
  instance._send_request = function guardedSend(this: unknown, options: PostHogRequest) {
    let scrubbed: PostHogRequest;
    try {
      scrubbed = {
        ...options,
        ...(typeof options.url === "string" ? { url: sanitizeJusticeTelemetryValue(options.url) } : {}),
        // Read as PostHog writes it (`JSON.stringify`, a bigint as its digits).
        ...(options.data !== undefined ? { data: sanitizeJusticeEventProperties({ value: JSON.parse(JSON.stringify(options.data, (_key, value: unknown) => (typeof value === "bigint" ? value.toString() : value))) as unknown }).value } : {}),
      };
    } catch {
      if (options.fireCallbackOnDrop) options.callback?.({ statusCode: 0 });
      return;
    }
    // The page's full address never rides along as `Referer` (a same-origin proxy would get it): origin only, as Sentry's transport sends.
    const fetchOptions = { ...((scrubbed as { fetchOptions?: Record<string, unknown> }).fetchOptions ?? {}), referrerPolicy: "strict-origin" };
    send.call(this ?? posthog, { ...scrubbed, fetchOptions });
  };
}

export function isAnalyticsEnabled(): boolean {
  return (
    isBrowser &&
    !TELEMETRY_OFF &&
    Boolean(env.VITE_POSTHOG_ENABLED) &&
    Boolean(env.VITE_POSTHOG_API_KEY) &&
    Boolean(env.VITE_POSTHOG_HOST) &&
    hasAnalyticsConsent()
  );
}

function ensurePostHogInitialized(posthog: PostHog): void {
  if (posthogInitialized) return;
  if (!isBrowser) return;
  // TEL-001: telemetry off until telemetryAddress ships (owner, 29 November 2026).
  if (TELEMETRY_OFF) return;
  if (!env.VITE_POSTHOG_ENABLED) return;
  if (!hasAnalyticsConsent()) return;

  const apiKey = env.VITE_POSTHOG_API_KEY;
  const apiHost = env.VITE_POSTHOG_HOST;
  if (!apiKey || !apiHost) return;

  try {
    // TEL-001: before init, so the requests init itself makes pass through it too.
    guardPostHogRequests(posthog);
    posthog.init(apiKey, {
      api_host: apiHost,
      autocapture: false,
      rageclick: false,
      capture_dead_clicks: false,
      capture_exceptions: false,
      capture_pageview: false,
      capture_pageleave: true,
      disable_session_recording: true,
      person_profiles: env.VITE_POSTHOG_PERSON_PROFILES ?? "identified_only",
      // The SDK adds its own properties after `capture` (the current and previous
      // URLs, the referrer, the document title): scrub the payload it sends.
      before_send: sanitizePostHogEvent,
      // The app uses no feature flags, and the flags request carries the initial
      // URL (a justice case number) without passing `before_send`.
      advanced_disable_flags: true,
      // Heatmap data is keyed by the raw page URL, which no property hook reaches.
      capture_heatmaps: false,
    });
    posthogInitialized = true;
  } catch {
    return;
  }

  try {
    posthog.register({
      app_version: env.VITE_APP_VERSION,
      app_name: env.VITE_APP_NAME,
      environment: env.VITE_APP_ENVIRONMENT,
    });
  } catch {
    // Ignore PostHog registration failures.
  }
}

/** A PostHog event as it leaves: its properties and person properties scrubbed of justice identifiers. */
export function sanitizePostHogEvent<T extends { properties?: Record<string, unknown>; $set?: Record<string, unknown>; $set_once?: Record<string, unknown> }>(
  event: T | null,
): T | null {
  if (!event) return event;
  // The shared sanitizer also masks procurement party codes in every string (D6, root): the SDK's URLs on any event.
  return {
    ...event,
    ...(event.properties ? { properties: sanitizeJusticeEventProperties(event.properties) } : {}),
    ...(event.$set ? { $set: sanitizeJusticeEventProperties(event.$set) } : {}),
    ...(event.$set_once ? { $set_once: sanitizeJusticeEventProperties(event.$set_once) } : {}),
  };
}

let _lastEventKey = "";
let _lastEventTs = 0;
const DEDUPE_MS = 300;

export function captureEvent(
  name: AnalyticsEventName,
  properties?: Record<string, unknown>
): void {
  try {
    if (!isAnalyticsEnabled()) return;
    const sanitized = sanitizeProps(properties);
    const key = `${name}:${JSON.stringify(sanitized ?? {})}`;
    const now = Date.now();
    if (_lastEventKey === key && now - _lastEventTs < DEDUPE_MS) return;
    _lastEventKey = key;
    _lastEventTs = now;
    withPostHog((posthog) => {
      posthog.capture(name, sanitized);
    });
  } catch {
    // silent
  }
}

function sanitizeProps(
  props?: Record<string, unknown>
): Record<string, unknown> | undefined {
  if (!props) return undefined;
  const clean: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(props)) {
    if (value === undefined) continue;
    if (value === null) {
      clean[key] = null;
      continue;
    }
    const sanitizedValue = sanitizeJusticeTelemetryValue(value, key);
    const t = typeof value;
    if (t === "string" || t === "number" || t === "boolean") {
      clean[key] = sanitizedValue;
    } else if (Array.isArray(sanitizedValue)) {
      clean[key] = sanitizedValue.slice(0, 20);
    } else if (t === "object") {
      clean[key] = JSON.parse(JSON.stringify(sanitizedValue));
    }
  }
  return clean;
}

export function safeTruncate(input: string, max: number = 80): string {
  if (input.length <= max) return input;
  return `${input.slice(0, Math.max(0, max - 1))}…`;
}

export function summarizeFilter(
  filter: AnalyticsFilterType
): Record<string, unknown> {
  return {
    period_type: filter.report_period?.type,
    period_selection: filter.report_period?.selection.dates ? "dates" : "interval",
    period_len: filter.report_period?.selection.dates?.length ?? 1,
    account_category: filter.account_category,
    normalization: filter.normalization,
    fn_codes_len: filter.functional_codes?.length ?? 0,
    ec_codes_len: filter.economic_codes?.length ?? 0,
    entity_types_len: filter.entity_types?.length ?? 0,
    tags_len: filter.tags?.length ?? 0,
    uat_len: filter.uat_ids?.length ?? 0,
    counties_len: filter.county_codes?.length ?? 0,
    budget_sector_len: filter.budget_sector_ids?.length ?? 0,
    funding_source_len: filter.funding_source_ids?.length ?? 0,
    has_prefixes: Boolean(
      (filter.functional_prefixes?.length ?? 0) +
        (filter.economic_prefixes?.length ?? 0)
    ),
  };
}

export function capturePageview(payload?: {
  pathname?: string;
  search?: string;
}): void {
  try {
    if (!isAnalyticsEnabled()) return;

    const rawPathname = payload?.pathname ?? window.location.pathname;
    const searchRaw = payload?.search ?? window.location.search ?? "";
    const rawSearch = searchRaw && !searchRaw.startsWith("?") ? `?${searchRaw}` : searchRaw;

    // A reader's search text (any `q` parameter, docs/design/landing-search-query-param.md) is masked first,
    // while its value's boundaries are still encoded.
    // Sanitize sensitive justice route params (partyKey, caseNumber, from,
    // unknown params) before they reach PostHog. Only the safe aggregate
    // allowlist is preserved on /justitie* URLs.
    const sanitizedFragment = sanitizeJusticeUrlFragment(
      withoutSearchTerms(`${rawPathname}${rawSearch}`),
    );
    // D6 (root, 19 November 2026): no procurement party's code goes to the analytics service.
    const scrubbedFragment = withoutProcurementPartyCodes(sanitizedFragment);
    const queryIndex = scrubbedFragment.indexOf("?");
    const pathname = queryIndex === -1 ? scrubbedFragment : scrubbedFragment.slice(0, queryIndex);
    const search = queryIndex === -1 ? "" : scrubbedFragment.slice(queryIndex);

    const url = `${window.location.origin}${pathname}${search}`;
    const host = window.location.host;
    withPostHog((posthog) => {
      posthog.capture("$pageview", {
        $current_url: url,
        $pathname: pathname,
        $host: host,
      });
    });
  } catch {
    // silent
  }
}

// Pageview tracking tied to TanStack Router location
export function usePageviewTracking(): void {
  const location = useLocation();
  const lastKeyRef = useRef<string>("");

  useEffect(() => {
    if (!isAnalyticsEnabled()) return;
    const pathname = location.pathname;
    const search = location.searchStr ?? "";
    const key = `${pathname}${search}`;
    if (lastKeyRef.current === key) return;
    lastKeyRef.current = key;

    capturePageview({ pathname, search });
  }, [location]);
}

export function clearPostHogPersistence(): void {
  if (!isBrowser) return;

  const shouldClearKey = (key: string) =>
    key.startsWith("ph_") || key.startsWith("__ph_opt_in_out_");

  try {
    for (const key of Object.keys(window.localStorage)) {
      if (shouldClearKey(key)) window.localStorage.removeItem(key);
    }
  } catch {
    // ignore
  }

  try {
    for (const key of Object.keys(window.sessionStorage)) {
      if (shouldClearKey(key)) window.sessionStorage.removeItem(key);
    }
  } catch {
    // ignore
  }

  try {
    const cookieNames = document.cookie
      .split(";")
      .map((entry) => entry.split("=")[0]?.trim())
      .filter((name): name is string => Boolean(name && shouldClearKey(name)));

    const expires = "Thu, 01 Jan 1970 00:00:00 GMT";
    const baseDomain = window.location.hostname
      .split(".")
      .slice(-2)
      .join(".");
    const domain = baseDomain.includes(".") ? `.${baseDomain}` : undefined;

    for (const name of cookieNames) {
      document.cookie = `${name}=; expires=${expires}; path=/`;
      if (domain) {
        document.cookie = `${name}=; expires=${expires}; path=/; domain=${domain}`;
      }
    }
  } catch {
    // ignore
  }
}

export const Analytics = {
  EVENTS,
  capture: captureEvent,
  pageviewHook: usePageviewTracking,
  capturePageview,
  clearPostHogPersistence,
  summarizeFilter,
  safeTruncate,
};

export default Analytics;
