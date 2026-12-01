/**
 * HTML is private by default. Existing route TTLs do not grant cache eligibility.
 */
type PublicPageCachePolicy = {
  canonicalHtml?: boolean;
  browserMaxAgeSeconds?: number;
  sharedMaxAgeSeconds: number;
  staleWhileRevalidateSeconds: number;
  vary?: readonly string[];
};

/** Only audited document routes may nominate a complete loader result for the CDN. */
export const HTML_CACHE_CANDIDATE = "X-Transparenta-HTML-Cache-Candidate";

export function createPublicPageCacheHeaders(
  policy: PublicPageCachePolicy,
): Record<string, string> {
  return {
    "Cache-Control": "private, no-store",
    "CDN-Cache-Control": "no-store",
    ...(policy.canonicalHtml && { [HTML_CACHE_CANDIDATE]: "1" }),
  };
}

export function createNoStoreHeaders(): Record<string, string> {
  return {
    "Cache-Control": "no-store",
  };
}
