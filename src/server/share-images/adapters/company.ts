// The company image's data adapter: the open company page's own read and gate, then the page's turnover by year, in the
// request's language. Legal persons only, rechecked on every request: a drawn picture is reused only after this read and
// gate, and only for the same data, so whatever the template draws must be in the model below. Never kept at the edge.
import { fetchPrivateCompanyProfile } from '@/features/private-companies/api/private-company-api'
import { formatEntityDisplayName } from '@/features/entities/lib/entity-display-name'
import { buildCompanyProfileModel, type CompanyProfileModel } from '@/features/private-companies/lib/company-profile-model'
import { sharedTurnover, type SharedTurnover } from '@/features/private-companies/lib/company-share-years'
import { isPrivateCompanyMockEnabled } from '@/features/private-companies/lib/mock-mode'
import { isCompanyProfileOpen } from '@/features/private-companies/seo/company-profile-access'
import { seededUnder } from '@/features/procurement/api/procurement-da-release-status'
import { isSeedCurrent } from '@/features/procurement/lib/disclosure-seed'
import { isCardName, visibleName } from '@/lib/share-image-name'
import type { PrivateCompanyProfile } from '@/schemas/private-company'
import type { ShareImageLocale } from '../types'
import type { CompanyShareModel } from '../templates/company'
import { columnsOf, figureWords } from './words'

/** More years than this between any two years the model walks is no company's history: no image, no model. */
const MAX_SPAN_YEARS = 60
/** More rows than this in any of the profile's yearly lists is no company's history either. */
const MAX_ROWS = 1_000
const TEXT = {
  ro: {
    publisher: { anaf: 'ANAF', mfp: 'Ministerul Finanțelor', unnamed: 'sursă nenumită' },
    turnover: (year: number) => `vânzări (cifra de afaceri) în ${year}`,
    firm: 'Firmă',
    from: (place: string) => `Firmă din ${place}`,
    town: (town: string, county: string | null) => `${town}${county ? `, județul ${county}` : ''}`,
    sector: (sector: string) => `București, sectorul ${sector}`,
    county: (county: string) => (county === 'București' ? county : `județul ${county}`),
  },
  en: {
    publisher: { anaf: 'ANAF', mfp: 'Ministry of Finance', unnamed: 'unnamed source' },
    turnover: (year: number) => `sales (turnover) in ${year}`,
    firm: 'Company',
    from: (place: string) => `Company in ${place}`,
    town: (town: string, county: string | null) => `${town === 'București' ? 'Bucharest' : town}${county ? `, ${county} County` : ''}`,
    sector: (sector: string) => `Bucharest, sector ${sector}`,
    county: (county: string) => (county === 'București' ? 'Bucharest' : `${county} County`),
  },
} as const

/**
 * True when every year the model would walk (statements, receipts, IFRS-file years) lies within `MAX_SPAN_YEARS` of the
 * others and no list is longer than `MAX_ROWS`: the model builds arrays over these spans on the request thread.
 */
export function withinSpan(profile: PrivateCompanyProfile): boolean {
  const receipts = profile.publicMoney?.byYear ?? []
  const filed = profile.ifrsFormYears ?? []
  // Counted before a single row is read: walking a huge list is the cost being bounded.
  if (profile.financials.length > MAX_ROWS || receipts.length > MAX_ROWS || filed.length > MAX_ROWS) return false
  let first = Number.POSITIVE_INFINITY
  let last = Number.NEGATIVE_INFINITY
  const see = (year: number | null): boolean => {
    if (year === null) return true
    if (!Number.isInteger(year)) return false
    if (year < first) first = year
    if (year > last) last = year
    return true
  }
  for (let index = 0; index < profile.financials.length; index += 1) if (!see(profile.financials[index]!.fiscalYear)) return false
  for (let index = 0; index < receipts.length; index += 1) if (!see(receipts[index]!.year)) return false
  for (let index = 0; index < filed.length; index += 1) if (!see(filed[index]!.fiscalYear)) return false
  return first > last || last - first <= MAX_SPAN_YEARS
}

/** The place the page names (`placeLabel`), in words: „Ploiești, județul Prahova"; null when it names none. */
function placeOf({ place }: CompanyProfileModel, hasTown: boolean, locale: ShareImageLocale): string | null {
  const text = TEXT[locale]
  const { label, county } = place
  if (!label) return null
  if (!hasTown) return text.county(label)
  const sector = /Sectorul\s+(\d)/u.exec(label)?.[1]
  if (sector) return text.sector(sector)
  // The label carries the county where the town's own name does not say it.
  const named = county !== null && label.endsWith(`, ${county}`)
  return text.town(formatEntityDisplayName(named ? label.slice(0, -county.length - 2) : label, locale), named ? county : null)
}

/** The words and numbers of a company's sales: its card's, and those of a public enterprise (`adapters/enterprise.ts`). `place`: where it is, null when the page names none. */
export function salesOf({ profile, model, turnover, locale }: { readonly profile: PrivateCompanyProfile; readonly model: CompanyProfileModel; readonly turnover: SharedTurnover; readonly locale: ShareImageLocale }) {
  const text = TEXT[locale]
  const { shown, isLatest, compared } = turnover
  const columns = columnsOf(compared.map((row) => ({ label: String(row.year), value: row.turnover, own: !isLatest && row.year === shown.year })), locale, 'RON')
  // Every publisher of the figures shown, the headline's first: a Ministry IFRS file's year is never credited to ANAF.
  const drawn = columns.length > 0 ? compared.filter((row) => row.turnover !== null) : []
  const [first, ...others] = [...new Set([shown.publisher, ...drawn.map((row) => row.publisher ?? null)])].map((publisher) => text.publisher[publisher ?? 'unnamed'])
  return {
    source: first!,
    ...(others.length > 0 ? { otherSource: others.join(', ') } : {}),
    place: placeOf(model, Boolean(profile.geography?.uatName ?? profile.address.locality), locale),
    name: visibleName(model.displayName),
    ...figureWords(shown.turnover, locale, 'RON'),
    line: text.turnover(shown.year),
    columns,
  }
}

/**
 * The company image's model, or null (the static image): a profile the page does not open (`isCompanyProfileOpen`:
 * published and a legal person), a name not written out in full, an implausible span of years, no turnover filed for the latest year, or none above zero in any year shown.
 */
export function companyShareModel({ profile, locale, now = new Date() }: {
  readonly profile: PrivateCompanyProfile | null
  readonly locale: ShareImageLocale
  readonly now?: Date
}): CompanyShareModel | null {
  if (!profile || !isCompanyProfileOpen(profile) || !isCardName(profile.legalName, profile.cui)) return null
  // The model builds year arrays over these spans on the request side: bound them before building.
  if (!withinSpan(profile)) return null
  const model = buildCompanyProfileModel(profile, { now })
  const turnover = sharedTurnover(model)
  if (!turnover) return null
  const text = TEXT[locale]
  const { place, ...sales } = salesOf({ profile, model, turnover, locale })
  return { ...(place ? { who: text.from(place), shortWho: place } : { who: text.firm }), ...sales }
}

/**
 * The profile as the page reads it, without the public money no card draws: under the direct-purchase publication read first, and stamped. A read stamped with
 * a publication older than one this process has seen says nothing about the company today (`isSeedCurrent`): it fails.
 */
export async function readCompanyForShare(cui: string, signal: AbortSignal): Promise<PrivateCompanyProfile | null> {
  const read = await seededUnder(async () => ({ profile: await fetchPrivateCompanyProfile(cui, signal, { publicMoney: false }) }))
  if (!isSeedCurrent(read)) throw new Error('Company profile read under an older publication')
  return read.profile
}

export async function loadCompanyShare(
  { params, locale, signal }: { readonly params: { readonly cui: string }; readonly locale: ShareImageLocale; readonly signal: AbortSignal },
  read: (cui: string, signal: AbortSignal) => Promise<PrivateCompanyProfile | null> = readCompanyForShare,
  /** Mocked companies data are no served truth: never drawn as a filing. */
  { isMock = isPrivateCompanyMockEnabled }: { readonly isMock?: () => boolean } = {},
): Promise<CompanyShareModel | null> {
  return isMock() ? null : companyShareModel({ profile: await read(params.cui, signal), locale })
}
