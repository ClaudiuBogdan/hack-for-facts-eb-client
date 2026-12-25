// The image's data adapter of a public enterprise: whose it is, its sales by year and what was left of them. Its sales are the company
// card's own (`salesOf`), under the company page's gate, rechecked on every request; whether it has a card is one rule with the page's
// head (`enterpriseShare`). No board member and no director, no share of the state: the sources give a control, not an ownership.
import { fetchPublicEnterpriseProfile } from '@/features/public-enterprises/api/public-enterprise-api'
import { enterpriseShare } from '@/features/public-enterprises/lib/enterprise-share'
import { buildCompanyProfileModel } from '@/features/private-companies/lib/company-profile-model'
import { isPrivateCompanyMockEnabled } from '@/features/private-companies/lib/mock-mode'
import type { PrivateCompanyProfile } from '@/schemas/private-company'
import type { PublicEnterpriseProfile } from '@/schemas/public-enterprise-profile'
import type { EnterpriseShareModel } from '../templates/enterprise'
import type { ShareImageLocale } from '../types'
import { readCompanyForShare, salesOf, withinSpan } from './company'
import { figureWords } from './words'

/**
 * The authorities of the state that control enterprises, by CUI, as everybody calls them: ANAF's list writes them without diacritics and at
 * full length. Null: the name does not fit the line, and the enterprise has its place instead, as one of an authority that is not here.
 */
export const AUTHORITIES: Readonly<Record<string, Readonly<Record<ShareImageLocale, string>> | null>> = {
  // Autoritatea pentru Administrarea Activelor Statului
  '11795573': null,
  // Agenția Domeniilor Statului
  '14818116': null,
  // Secretariatul General al Guvernului
  '4283422': null,
  // Serviciul Român de Informații
  '4204291': null,
  '24931499': { ro: 'Ministerul Economiei', en: 'Ministry of Economy' },
  '13729380': { ro: 'Ministerul Educației', en: 'Ministry of Education' },
  '43507695': { ro: 'Ministerul Energiei', en: 'Ministry of Energy' },
  '13633330': { ro: 'Ministerul Transporturilor', en: 'Ministry of Transport' },
  '16335444': { ro: 'Ministerul Mediului', en: 'Ministry of Environment' },
  '4266669': { ro: 'Ministerul Muncii', en: 'Ministry of Labour' },
  '4221306': { ro: 'Ministerul Finanțelor', en: 'Ministry of Finance' },
  '4192812': { ro: 'Ministerul Culturii', en: 'Ministry of Culture' },
  '11424532': { ro: 'Ministerul Apărării', en: 'Ministry of Defence' },
  '4221187': { ro: 'Ministerul Agriculturii', en: 'Ministry of Agriculture' },
  '4266456': { ro: 'Ministerul Sănătății', en: 'Ministry of Health' },
  '26369185': { ro: 'Ministerul Dezvoltării', en: 'Ministry of Development' },
  '4265795': { ro: 'Camera Deputaților', en: 'Chamber of Deputies' },
  '361684': { ro: 'Banca Națională', en: 'National Bank' },
  '17344491': { ro: 'Agenția pentru Pescuit', en: 'Fisheries Agency' },
}

const TEXT = {
  ro: { enterprise: 'Întreprindere publică', from: (place: string) => `din ${place}`, profit: 'profit net', loss: 'pierdere netă', none: 'rezultat net' },
  en: { enterprise: 'Public enterprise', from: (place: string) => `in ${place}`, profit: 'net profit', loss: 'net loss', none: 'net result' },
} as const

export function enterpriseShareModel({ profile, company, locale, now = new Date() }: {
  readonly profile: PublicEnterpriseProfile | null
  readonly company: PrivateCompanyProfile | null
  readonly locale: ShareImageLocale
  readonly now?: Date
}): EnterpriseShareModel | null {
  if (!company || !withinSpan(company)) return null
  const share = enterpriseShare({ profile, company, now })
  if (!share) return null
  const text = TEXT[locale]
  const { place, ...sales } = salesOf({ profile: company, model: buildCompanyProfileModel(company, { now }), turnover: share.turnover, locale })
  const authority = share.authorityCui === null ? null : AUTHORITIES[share.authorityCui]?.[locale]
  const result = figureWords(Math.abs(share.net), locale, 'RON')
  return {
    // The short form leaves out the county or the sector.
    ...(authority ? { who: `${text.enterprise} · ${authority}` }
      : place ? { who: `${text.enterprise} ${text.from(place)}`, shortWho: `${text.enterprise} ${text.from(place.split(', ')[0]!)}` }
        : { who: text.enterprise }),
    ...sales,
    second: `${share.net === 0 ? text.none : share.net < 0 ? text.loss : text.profit}: ${result.figure}\u00a0${result.unit}`,
  }
}

export async function loadEnterpriseShare(
  { params, locale, signal }: { readonly params: { readonly cui: string }; readonly locale: ShareImageLocale; readonly signal: AbortSignal },
  read: { readonly profile: typeof fetchPublicEnterpriseProfile; readonly company: typeof readCompanyForShare } = { profile: fetchPublicEnterpriseProfile, company: readCompanyForShare },
  /** Mocked companies data are no served truth: never drawn as a filing. */
  { isMock = isPrivateCompanyMockEnabled }: { readonly isMock?: () => boolean } = {},
): Promise<EnterpriseShareModel | null> {
  if (isMock()) return null
  const [profile, company] = await Promise.all([read.profile(params.cui, signal), read.company(params.cui, signal)])
  return enterpriseShareModel({ profile, company, locale })
}
