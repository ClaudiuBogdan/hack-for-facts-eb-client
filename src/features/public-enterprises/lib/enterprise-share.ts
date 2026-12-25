import { buildCompanyProfileModel } from '@/features/private-companies/lib/company-profile-model'
import { sharedTurnover, type SharedTurnover } from '@/features/private-companies/lib/company-share-years'
import { FILE_NOTES, STATUS_ACTIVE } from '@/features/private-companies/lib/company-status-codes'
import { admittedNet } from '@/features/private-companies/lib/financial-qualification'
import { isCompanyProfileOpen } from '@/features/private-companies/seo/company-profile-access'
import { isCardName } from '@/lib/share-image-name'
import type { PrivateCompanyProfile } from '@/schemas/private-company'
import type { PublicEnterpriseProfile } from '@/schemas/public-enterprise-profile'
import { amepipYears, downLanes, isControlSource, isFunctioning, s1001State } from './enterprise-model'

/**
 * Whether every source that speaks of the enterprise's life has it in business. The register: every code is „funcțiune", but for
 * the notes in its file that say nothing of its end (`FILE_NOTES`: „mandat administratori expirat"); one that nobody has named is neither. ANAF's list and
 * AMEPIP's newest year: their own word, where they give one. ANAF: no inactive taxpayer.
 */
export function isInBusiness(profile: PublicEnterpriseProfile, company: PrivateCompanyProfile): boolean {
  const { identifiers, observationsTruncated } = company.registry
  const life = identifiers.flatMap(({ statusCodes }) => statusCodes).filter((code) => !Object.prototype.hasOwnProperty.call(FILE_NOTES, code))
  const listed = s1001State(profile).raw?.trim()
  const years = amepipYears(profile)
  const reported = years[years.length - 1]?.status
  return (
    life.length > 0 &&
    life.every((code) => code === STATUS_ACTIVE) &&
    !observationsTruncated &&
    (!listed || listed.toUpperCase() === 'ACTIV') &&
    (!reported || isFunctioning(reported)) &&
    company.fiscal.inactive !== true
  )
}

/** Sales older than this many years are no news of how the enterprise does. */
const MAX_AGE_YEARS = 2

export type EnterpriseShare = {
  readonly turnover: SharedTurnover
  /** What was left of the latest year's sales, a loss below zero. */
  readonly net: number
  /** The one authority that every source names; null where they name several, or one without its code. */
  readonly authorityCui: string | null
}

/**
 * What a share picture of the enterprise may say; null where the section's picture is shown. One rule for the picture and for the head that
 * describes it: an enterprise in business, by its company's open page, with sales in the latest year and a result no larger than them, for
 * such a one wants an explanation that a picture has no room for.
 */
export function enterpriseShare({ profile, company, now = new Date() }: {
  readonly profile: PublicEnterpriseProfile | null
  readonly company: PrivateCompanyProfile | null | undefined
  readonly now?: Date
}): EnterpriseShare | null {
  if (!profile?.isCurrentMember || downLanes(profile).length > 0) return null
  if (!company || !isCompanyProfileOpen(company) || !isCardName(company.legalName, company.cui) || !isInBusiness(profile, company)) return null
  const model = buildCompanyProfileModel(company, { now })
  const turnover = sharedTurnover(model)
  const net = model.latest && admittedNet(model.latest)?.value
  if (!turnover?.isLatest || turnover.shown.year < now.getFullYear() - MAX_AGE_YEARS) return null
  if (net === null || net === undefined || Math.abs(net) > turnover.shown.turnover) return null
  const authorities = new Set(profile.authorityEdges.filter(({ sourceFamily }) => isControlSource(sourceFamily)).map(({ authorityCui }) => authorityCui))
  return { turnover, net, authorityCui: authorities.size === 1 ? [...authorities][0]! : null }
}
