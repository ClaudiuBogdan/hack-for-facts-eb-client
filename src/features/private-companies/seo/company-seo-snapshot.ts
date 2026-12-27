import { isCardName } from '@/lib/share-image-name'
import type { PrivateCompanyProfile } from '@/schemas/private-company'
import { buildCompanyProfileModel } from '../lib/company-profile-model'
import { sharedTurnover } from '../lib/company-share-years'
import { reportedNumber } from '../lib/financial-qualification'
import { isCompanyProfileOpen } from './company-profile-access'

/**
 * What the company's head says, read once by the server's loader from the profile it rendered (imported there on
 * demand: the route file is in every route's entry chunk, and the model is not). Only facts the page prints, in no
 * language: the head words them in the request's own (`buildPrivateCompanyRouteHead`).
 *
 * - `name`: the heading's own reader casing ("OMV Petrom SA"); `legalName`: the registry's ("OMV PETROM SA").
 * - `open`: the privacy switch (`isCompanyProfileOpen`, PRIV-GC4D).
 * - `latest`: the last filed year's REPORTED turnover and employees, as the page's figures read them.
 */
export type CompanySeoSnapshot = {
  readonly cui: string
  readonly name: string
  readonly legalName: string
  readonly open: boolean
  readonly legalForm: string | null
  readonly place: string | null
  readonly county: string | null
  /** The company has a share picture of its own; else the page shows the section's (`sharedTurnover`). */
  readonly pictured: boolean
  readonly latest: { readonly year: number; readonly turnover: number | null; readonly employees: number | null } | null
}

export function buildCompanySeoSnapshot(profile: PrivateCompanyProfile, cui: string): CompanySeoSnapshot {
  const model = buildCompanyProfileModel(profile)
  const { latest } = model
  return {
    cui,
    name: model.displayName,
    legalName: profile.legalName,
    open: isCompanyProfileOpen(profile),
    legalForm: profile.legalForm,
    place: model.place.label,
    county: model.place.county,
    pictured: isCompanyProfileOpen(profile) && isCardName(profile.legalName, profile.cui) && sharedTurnover(model) !== null,
    latest: latest ? { year: latest.fiscalYear, turnover: reportedNumber(latest, 'turnover'), employees: reportedNumber(latest, 'employees') } : null,
  }
}
