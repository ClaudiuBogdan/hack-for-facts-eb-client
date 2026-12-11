/** PostHog is on (TEL-001, owner 11 December 2026): every address it sees is a route template (`src/lib/privacy/telemetry-address.ts`),
 * and it starts only with analytics consent. Setting this to true turns PostHog off again, whatever the deployment says.
 * Sentry uses a separate consent-gated transport with an explicit field allowlist.
 */
export const TELEMETRY_OFF: boolean = false
