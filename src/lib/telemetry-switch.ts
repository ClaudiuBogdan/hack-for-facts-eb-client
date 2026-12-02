/** PostHog stays off until TEL-001's route-template sanitization ships.
 * Sentry uses a separate consent-gated transport with an explicit field allowlist.
 */
export const TELEMETRY_OFF: boolean = true
