import { getSiteUrl } from '@/config/env'

/**
 * The @id of Transparenta.eu's `Organization` node, which the root route emits on every page. Other JSON-LD names the
 * site by this @id alone (a profile's `WebPage.publisher`), so there is one description of the site, never a second
 * inline one that could disagree with it or be read as an item of its own.
 */
export function siteOrganizationId(): string {
  return `${getSiteUrl()}#organization`
}
