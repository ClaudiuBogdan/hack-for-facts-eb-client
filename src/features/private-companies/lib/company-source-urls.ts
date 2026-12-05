/**
 * The official addresses the company pages cite for their data: the hub's source links and the profile's JSON-LD
 * `isBasedOn` (Search Console, 5 Dec 2026), one spelling for both.
 */

/** ONRC's catalogue on data.gov.ro: the trade registry's open data. */
export const ONRC_OPEN_DATA_URL = 'https://data.gov.ro/ro/organization/onrc'

/** The Ministry of Finance's catalogue on data.gov.ro: the annual financial statements, year by year. */
export const MF_OPEN_DATA_URL = 'https://data.gov.ro/organization/mfp'

/**
 * ANAF, by its home page: the publisher of the statements from 2019. Not its web service nor that service's
 * documentation, which serve the API, not readers (owner, 5 December 2026).
 */
export const ANAF_SITE_URL = 'https://www.anaf.ro/'

/**
 * An address on ANAF's web service (webservicesp.anaf.ro): it answers the API, not readers, so the client never links
 * it (owner, 5 December 2026); the publisher stays named as plain text.
 */
export function isAnafWebServiceUrl(url: string | null | undefined): boolean {
  if (!url) return false
  // Any text naming the service's host, however it is written around it.
  if (/webservicesp\.anaf\.ro/iu.test(url)) return true
  // And the host as a browser reads it in a link (percent-encoded, a trailing dot): as an absolute address first, else
  // resolved like a relative one (scheme-relative).
  const text = url.trim()
  for (const parse of [() => new URL(text), () => new URL(text, 'https://transparenta.invalid/')]) {
    try {
      return parse().hostname.toLowerCase().replace(/\.+$/u, '') === 'webservicesp.anaf.ro'
    } catch {
      // Not this way: try the next.
    }
  }
  return false
}
