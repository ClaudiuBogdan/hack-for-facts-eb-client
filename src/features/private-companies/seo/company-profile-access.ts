import type { PrivateCompanyProfile } from '@/schemas/private-company'

/**
 * The one switch for what a company's page publishes beyond its HTML (PRIV-GC4D, open with the owner; root's interim
 * rule of 30 Nov 2026, with personal-data). Open only for a company the registry's published edition calls an
 * eligible legal person: the page is then indexed, names itself in JSON-LD, answers in markdown and offers its agent
 * tools. Everything else is closed, failing safe: a person trading under their own name (`excluded`), an unsettled
 * case (`unresolved`), a CUI outside the edition (no profile), an edition not published, an API that did not say.
 * A closed page shows the same body; it is only kept out of indexes and agent outputs.
 *
 * The owner's answer to PRIV-GC4D changes this function, and nothing else.
 */
export function isCompanyProfileOpen(profile: Pick<PrivateCompanyProfile, 'registry'> | null | undefined): boolean {
  if (!profile) return false
  const { registry } = profile
  return registry.registry.state === 'published' && registry.profile?.legalPersonEligibility === 'eligible'
}
