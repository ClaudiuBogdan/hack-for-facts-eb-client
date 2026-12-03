// The company image's data adapter: the open company page's own read and gate, then the page's figure row, in the
// request's language. Legal persons only, rechecked on every request (no copy of a company image is kept anywhere).
import type { MessageDescriptor } from '@lingui/core'
import { fetchPrivateCompanyProfile } from '@/features/private-companies/api/private-company-api'
import { legalFormName } from '@/features/private-companies/lib/company-legal-forms'
import { buildCompanyProfileModel, type CompanyProfileModel } from '@/features/private-companies/lib/company-profile-model'
import { yearRowsOf } from '@/features/private-companies/lib/company-years-rows'
import { isPrivateCompanyMockEnabled } from '@/features/private-companies/lib/mock-mode'
import { admittedNet, reportedNumber } from '@/features/private-companies/lib/financial-qualification'
import { isCompanyProfileOpen } from '@/features/private-companies/seo/company-profile-access'
import { seededUnder } from '@/features/procurement/api/procurement-da-release-status'
import { isSeedCurrent } from '@/features/procurement/lib/disclosure-seed'
import { loadedTranslatorFor } from '@/lib/i18n'
import type { PrivateCompanyProfile } from '@/schemas/private-company'
import type { ShareImageLocale } from '../types'
import type { Figure } from '../templates/parts'
import type { ProfileShareModel } from '../templates/profile'
import { shortMoney, wholeNumber } from '../templates/format'

/** More years than this between any two years the model walks is no company's history: no image, no model. */
const MAX_SPAN_YEARS = 60
/** More rows than this in any of the profile's yearly lists is no company's history either. */
const MAX_ROWS = 1_000
/** The chart's years: the newest seven of the page's turnover series. */
const CHART_YEARS = 7

/** The receipt instruments, in the order the page's public-money figure names them (`company-profile-text.ts`). */
const SUMMED_FLOWS = ['procurement_contract', 'direct_acquisition', 'pnrr_payment', 'pnrr_subcontract', 'budget_execution'] as const

const TEXT = {
  ro: {
    section: 'Firme',
    publisher: { anaf: 'ANAF', mfp: 'Ministerul Finanțelor', unnamed: 'sursă nenumită' },
    turnover: (year: number) => `cifra de afaceri în ${year}`,
    series: 'Cifra de afaceri, an de an',
    profit: 'Profit net',
    loss: 'Pierdere netă',
    zero: 'Rezultat net',
    employees: 'Salariați',
    flows: { procurement_contract: 'contracte', direct_acquisition: 'achiziții directe', pnrr_payment: 'plăți PNRR', pnrr_subcontract: 'subcontracte PNRR', budget_execution: 'plăți din buget' },
    and: 'și',
    money: (list: string) => `Valori din ${list}`,
    undated: (range: string) => `${range} și fără an`,
    onlyUndated: 'fără an în sursă',
  },
  en: {
    section: 'Companies',
    publisher: { anaf: 'ANAF', mfp: 'Ministry of Finance', unnamed: 'unnamed source' },
    turnover: (year: number) => `turnover in ${year}`,
    series: 'Turnover, by year',
    profit: 'Net profit',
    loss: 'Net loss',
    zero: 'Net result',
    employees: 'Employees',
    flows: { procurement_contract: 'contracts', direct_acquisition: 'direct purchases', pnrr_payment: 'PNRR payments', pnrr_subcontract: 'PNRR subcontracts', budget_execution: 'budget payments' },
    and: 'and',
    money: (list: string) => `Values from ${list}`,
    undated: (range: string) => `${range} and undated`,
    onlyUndated: 'no year in the source',
  },
} as const

/** A legal form's name, or any page message, in the request's language. */
export type ShareTranslate = (descriptor: MessageDescriptor) => string

/**
 * True when every year the model would walk (statements, receipts, IFRS-file years) lies within `MAX_SPAN_YEARS` of the
 * others and no list is longer than `MAX_ROWS`: the model builds arrays over these spans on the request thread.
 */
function withinSpan(profile: PrivateCompanyProfile): boolean {
  const lists = [profile.financials.map((year) => year.fiscalYear), (profile.publicMoney?.byYear ?? []).map((row) => row.year), (profile.ifrsFormYears ?? []).map((year) => year.fiscalYear)]
  let first = Number.POSITIVE_INFINITY
  let last = Number.NEGATIVE_INFINITY
  for (const list of lists) {
    if (list.length > MAX_ROWS) return false
    for (const year of list) {
      if (year === null) continue
      if (!Number.isInteger(year)) return false
      if (year < first) first = year
      if (year > last) last = year
    }
  }
  return first > last || last - first <= MAX_SPAN_YEARS
}

function listing(parts: readonly string[], locale: ShareImageLocale): string {
  if (parts.length <= 1) return parts[0] ?? ''
  return `${parts.slice(0, -1).join(', ')} ${TEXT[locale].and} ${parts[parts.length - 1]}`
}

/**
 * The page's public-money figure (`companyFigures`): the published receipts it sums, labelled by the instruments in it
 * (`moneyFigureLabel`, CSEO-011), with the receipts' period (`moneyPeriod`). None when no receipt has a published amount.
 */
function moneyFigure(model: CompanyProfileModel, locale: ShareImageLocale): Figure | null {
  const { money } = model
  if (!money.flows.some((flow) => flow.receipt && flow.total !== null)) return null
  const text = TEXT[locale]
  const summed = new Set(money.flows.filter((flow) => flow.receipt && flow.total !== null).map((flow) => flow.flowType))
  const label = text.money(listing(SUMMED_FLOWS.filter((flowType) => summed.has(flowType)).map((flowType) => text.flows[flowType]), locale))
  const { firstYear, lastYear, undated } = money
  const range = firstYear === null || lastYear === null ? null : firstYear === lastYear ? String(firstYear) : `${firstYear}–${lastYear}`
  const period = range === null ? (undated.count > 0 ? text.onlyUndated : null) : undated.count > 0 ? text.undated(range) : range
  return { label, value: shortMoney(money.received, locale), ...(period ? { note: period } : {}), wrap: true }
}

/**
 * The company image's model, or null (the static image): a profile the page does not open (`isCompanyProfileOpen`:
 * published and a legal person), an implausible span of years, or no turnover in the latest filed year.
 */
export function companyShareModel({ profile, locale, translate, now = new Date() }: {
  readonly profile: PrivateCompanyProfile | null
  readonly locale: ShareImageLocale
  readonly translate: ShareTranslate
  readonly now?: Date
}): ProfileShareModel | null {
  if (!profile || !isCompanyProfileOpen(profile)) return null
  // The model builds year arrays over these spans on the request side: bound them before building.
  if (!withinSpan(profile)) return null
  const model = buildCompanyProfileModel(profile, { now })
  const { latest } = model
  const turnover = latest ? reportedNumber(latest, 'turnover') : null
  if (!latest || turnover === null) return null
  const text = TEXT[locale]
  const net = admittedNet(latest)?.value ?? null
  const employees = reportedNumber(latest, 'employees')
  const money = moneyFigure(model, locale)
  const form = legalFormName(profile.legalForm, translate)
  const subtitle = [form, model.place.label].filter(Boolean).join(' · ')
  // The page's year rows (`yearRowsOf`): typed years and years held only in the IFRS file, so a filed year is no gap.
  const points = yearRowsOf(model).slice(-CHART_YEARS).map((row) => ({ label: String(row.year), value: row.turnover }))
  const figures: Figure[] = [
    ...(net === null ? [] : [{ label: net > 0 ? text.profit : net < 0 ? text.loss : text.zero, value: shortMoney(Math.abs(net), locale) }]),
    ...(employees === null ? [] : [{ label: text.employees, value: wholeNumber(employees, locale) }]),
    ...(money ? [money] : []),
  ]
  return {
    section: text.section,
    period: String(latest.fiscalYear),
    source: text.publisher[latest.sourceSystem ?? 'unnamed'],
    title: model.displayName,
    ...(subtitle ? { subtitle } : {}),
    headline: { value: shortMoney(turnover, locale), label: text.turnover(latest.fiscalYear) },
    series: { caption: text.series, points },
    figures,
  }
}

/**
 * The profile as the page reads it: under the direct-purchase publication read first, and stamped. A read stamped with
 * a publication older than one this process has seen is dropped, as the page drops such a seed (`isSeedCurrent`).
 */
export async function readCompanyForShare(cui: string, signal: AbortSignal): Promise<PrivateCompanyProfile | null> {
  const read = await seededUnder(async () => ({ profile: await fetchPrivateCompanyProfile(cui, signal) }))
  return isSeedCurrent(read) ? read.profile : null
}

/** The request language's translator, its catalogs loaded first: the image has no page render to load them. */
async function requestTranslator(locale: ShareImageLocale): Promise<ShareTranslate> {
  const i18n = await loadedTranslatorFor(locale)
  return (descriptor) => i18n._(descriptor)
}

export async function loadCompanyShare(
  { params, locale, signal }: { readonly params: { readonly cui: string }; readonly locale: ShareImageLocale; readonly signal: AbortSignal },
  read: (cui: string, signal: AbortSignal) => Promise<PrivateCompanyProfile | null> = readCompanyForShare,
  { isMock = isPrivateCompanyMockEnabled, translator = requestTranslator }: {
    /** Mocked companies data are no served truth: never drawn as a filing. */
    readonly isMock?: () => boolean
    readonly translator?: (locale: ShareImageLocale) => Promise<ShareTranslate>
  } = {},
): Promise<ProfileShareModel | null> {
  if (isMock()) return null
  const [profile, translate] = await Promise.all([read(params.cui, signal), translator(locale)])
  return companyShareModel({ profile, locale, translate })
}
