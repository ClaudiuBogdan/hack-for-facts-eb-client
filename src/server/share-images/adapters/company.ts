// The company image's data adapter: the open company page's own read and gate, then the page's figure row, in the
// request's language. Legal persons only, rechecked on every request (no copy of a company image is kept anywhere).
import type { MessageDescriptor } from '@lingui/core'
import { fetchPrivateCompanyProfile } from '@/features/private-companies/api/private-company-api'
import { legalFormName } from '@/features/private-companies/lib/company-legal-forms'
import { buildCompanyProfileModel, type CompanyProfileModel } from '@/features/private-companies/lib/company-profile-model'
import { admittedNet, reportedNumber } from '@/features/private-companies/lib/financial-qualification'
import { isCompanyProfileOpen } from '@/features/private-companies/seo/company-profile-access'
import { seededUnder } from '@/features/procurement/api/procurement-da-release-status'
import { isSeedCurrent } from '@/features/procurement/lib/disclosure-seed'
import { translatorFor } from '@/lib/i18n'
import type { PrivateCompanyProfile } from '@/schemas/private-company'
import type { ShareImageLocale } from '../types'
import type { Figure } from '../templates/parts'
import type { ProfileShareModel } from '../templates/profile'
import { shortMoney, wholeNumber } from '../templates/format'

/** More years than this between a profile's first and last statement is no company's history: no image, no model. */
const MAX_SPAN_YEARS = 60
/** The chart's years: the newest seven of the page's turnover series. */
const CHART_YEARS = 7

/** The receipt instruments, in the order the page's public-money figure names them (`company-profile-text.ts`). */
const SUMMED_FLOWS = ['procurement_contract', 'direct_acquisition', 'pnrr_payment', 'pnrr_subcontract', 'budget_execution'] as const

const TEXT = {
  ro: {
    section: 'Firme',
    publisher: { anaf: 'ANAF', mfp: 'Ministerul Finanțelor' },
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
    publisher: { anaf: 'ANAF', mfp: 'Ministry of Finance' },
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
    onlyUndated: 'undated in the source',
  },
} as const

/** One translator per language, made once: the legal form's name in the request's language, not the reader's ambient one. */
const translators = new Map<ShareImageLocale, (descriptor: MessageDescriptor) => string>()
function translatorOf(locale: ShareImageLocale) {
  let translate = translators.get(locale)
  if (!translate) {
    const i18n = translatorFor(locale)
    translate = (descriptor) => i18n._(descriptor)
    translators.set(locale, translate)
  }
  return translate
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
export function companyShareModel({ profile, locale, now = new Date() }: { readonly profile: PrivateCompanyProfile | null; readonly locale: ShareImageLocale; readonly now?: Date }): ProfileShareModel | null {
  if (!profile || !isCompanyProfileOpen(profile)) return null
  const years = profile.financials.map((year) => year.fiscalYear)
  // The model builds a year array over the whole span, on the request side: bound it before building.
  if (years.length > 0 && Math.max(...years) - Math.min(...years) > MAX_SPAN_YEARS) return null
  const model = buildCompanyProfileModel(profile, { now })
  const { latest } = model
  const turnover = latest ? reportedNumber(latest, 'turnover') : null
  if (!latest || turnover === null) return null
  const text = TEXT[locale]
  const net = admittedNet(latest)?.value ?? null
  const employees = reportedNumber(latest, 'employees')
  const money = moneyFigure(model, locale)
  const form = legalFormName(profile.legalForm, translatorOf(locale))
  const subtitle = [form, model.place.label].filter(Boolean).join(' · ')
  const points = model.series.turnover.slice(-CHART_YEARS).map((point) => ({ label: String(point.year), value: point.value }))
  const figures: Figure[] = [
    ...(net === null ? [] : [{ label: net > 0 ? text.profit : net < 0 ? text.loss : text.zero, value: shortMoney(Math.abs(net), locale) }]),
    ...(employees === null ? [] : [{ label: text.employees, value: wholeNumber(employees, locale) }]),
    ...(money ? [money] : []),
  ]
  return {
    section: text.section,
    period: String(latest.fiscalYear),
    source: latest.sourceSystem ? text.publisher[latest.sourceSystem] : text.publisher.anaf,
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

export async function loadCompanyShare(
  { params, locale, signal }: { readonly params: { readonly cui: string }; readonly locale: ShareImageLocale; readonly signal: AbortSignal },
  read: (cui: string, signal: AbortSignal) => Promise<PrivateCompanyProfile | null> = readCompanyForShare,
): Promise<ProfileShareModel | null> {
  return companyShareModel({ profile: await read(params.cui, signal), locale })
}
