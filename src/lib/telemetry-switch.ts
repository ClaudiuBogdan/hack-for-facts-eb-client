/**
 * Telemetry is off, whatever the deployment's environment says (owner, 29 November 2026, via root: "telemetry off"
 * until TEL-001's `telemetryAddress` ships). Neither PostHog nor Sentry starts, so no address, and no party code in
 * one, leaves the browser. The environment's VITE_POSTHOG_ENABLED and VITE_SENTRY_ENABLED are sealed in production,
 * so the switch lives here; turning telemetry back on is setting this to false once TEL-001 is closed.
 */
export const TELEMETRY_OFF: boolean = true
