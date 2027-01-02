import { z } from 'zod'
import type { WebMcpTool } from '@/lib/webmcp/model-context'
import { holdsOldPortal } from '@/features/procurement/lib/direct-years'
import { procurementRecordPath } from '@/features/procurement/lib/record-path'
import { COMPANY_PAYMENT_GRAINS, type PrivateCompanySearchState } from '@/schemas/private-company-profile-search'
import type { PrivateCompanyProfile } from '@/schemas/private-company'
import { effectiveGrain, paymentGrainsOf, type CompanyProcurementRead, type ProcurementRecordRow } from '../lib/company-procurement-read'
import { buildCompanyProfileModel, type CompanyMoneyRead, type CompanyProfileModel, type MoneyKind, type MoneyYear } from '../lib/company-profile-model'
import { displayCompanyName } from '../lib/company-name-display'
import { statusText } from '../lib/company-profile-text'
import { yearRowsOf } from '../lib/company-years-rows'
import { isCompanyProfileOpen } from '../seo/company-profile-access'

/**
 * The company profile's WebMCP tools (contract C11; owner's Q2 of 30 Nov 2026: four). Three read what the page
 * shows, one switches its payments view; none writes, sends or signs anything.
 *
 * - `get_company_summary`: the company and its latest filed year, public money by instrument (PNRR commitments apart).
 * - `get_company_financials`: every filed year's turnover, net result and employees.
 * - `get_company_public_money`: public money by year, and the SEAP buyers once the page has read them.
 * - `show_company_payments`: contracts or direct purchases (the page's `plati`).
 *
 * Off for a closed company (PRIV-GC4D: a person's business): no tool is registered. Outputs carry only what the page
 * prints (C13); names come from registries as spelled there, so the readers are `untrustedContentHint`.
 */

type Locale = 'ro' | 'en'

/** What the page's SEAP part holds now: the tools never answer with another view's figures. */
export type CompanyToolsProcurement = { readonly status: 'pending' } | { readonly status: 'failed' } | { readonly status: 'ready'; readonly read: CompanyProcurementRead }

export type CompanyWebMcpContext = {
  readonly cui: string
  readonly locale: Locale
  readonly siteUrl: string
  /** The company the page shows (its registry verdict), or null while it shows none. */
  readonly shown: PrivateCompanyProfile | null
  /** The company the page shows when a tool runs (defaults to `shown`). */
  readonly readShown?: () => PrivateCompanyProfile | null
  /** The public money, where the page reads it apart from the profile (the company page): the profile's own otherwise. */
  readonly money?: CompanyMoneyRead
  readonly procurement: CompanyToolsProcurement
  readonly search: PrivateCompanySearchState
  /** Changes the page's URL state, as its own controls do. */
  readonly choose: (patch: Partial<PrivateCompanySearchState>) => void
}

const NO_INPUT = z.object({}).strict()
const PaymentsInput = z
  .object({ plati: z.enum(COMPANY_PAYMENT_GRAINS).describe('Which public-money records the page lists: contracte (contract awards) or achizitii-directe (direct purchases).') })
  .strict()
const SCHEMAS = {
  none: z.toJSONSchema(NO_INPUT, { io: 'input' }) as Readonly<Record<string, unknown>>,
  payments: z.toJSONSchema(PaymentsInput, { io: 'input' }) as Readonly<Record<string, unknown>>,
} as const

function parse<T>(schema: z.ZodType<T>, input: unknown): T {
  const result = schema.safeParse(input ?? {})
  if (!result.success) throw new Error(`Invalid input: ${result.error.issues.map((issue) => `${issue.path.join('.') || 'input'} ${issue.message}`).join('; ')}`)
  return result.data
}

const PUBLISHERS: Readonly<Record<string, string>> = { anaf: 'ANAF', mfp: 'Ministry of Finance' }

/** Beside a number of direct purchases that holds January to March 2018, as the page's own note (`OldPortalNote`). */
const OLD_PORTAL = { countNote: 'includes January to March 2018, when SEAP recorded each product as its own purchase: do not compare this number with other periods' } as const

export function buildCompanyWebMcpTools(context: CompanyWebMcpContext): readonly WebMcpTool[] {
  if (!context.shown || !isCompanyProfileOpen(context.shown)) return []
  const { cui, locale, siteUrl } = context
  const readShown = context.readShown ?? (() => context.shown)
  const pageUrl = (search: PrivateCompanySearchState = context.search, markdown = false) => {
    const params = new URLSearchParams()
    if (!markdown && search.plati) params.set('plati', search.plati)
    if (locale === 'en') params.set('lang', 'en')
    const query = params.toString()
    return `${siteUrl}/companies/${encodeURIComponent(cui)}${markdown ? '.md' : ''}${query ? `?${query}` : ''}`
  }
  // The record page a listed record links to, as the money band's rows do.
  const recordUrl = (row: ProcurementRecordRow) =>
    `${siteUrl}${procurementRecordPath(row.grain, row.id)}${locale === 'en' ? '?lang=en' : ''}`
  const readModel = () => {
    const profile = readShown()
    return profile && isCompanyProfileOpen(profile) ? buildCompanyProfileModel(profile, context.money ? { money: context.money } : {}) : null
  }
  // The public money while its own read is pending or failed: said so, never an empty answer read as "none".
  const moneyUnread = (model: CompanyProfileModel) =>
    model.money.status === 'pending' ? { status: 'loading' as const } : model.money.status === 'failed' ? { status: 'unreadable' as const } : null
  const at = (series: readonly { readonly year: number; readonly value: number | null }[], year: number) => series.find((point) => point.year === year)?.value ?? null
  // The net result as the evaluator admits it; a profit admitted where the result is held goes apart, as the page
  // names it: a profit is never called the net result.
  const bottomLine = (model: CompanyProfileModel, year: number) => {
    const point = model.series.net.find((candidate) => candidate.year === year)
    return { netResult: at(model.series.netResult, year), ...(point?.kind === 'profit' ? { netProfit: point.value } : {}) }
  }

  const summary = async () => {
    const model = readModel()
    if (!model) return { status: 'unavailable' }
    const { latest, money } = model
    return {
      status: 'ready',
      company: {
        name: displayCompanyName(model.profile.legalName),
        cui,
        legalForm: model.profile.legalForm,
        place: model.place.label,
        county: model.place.county,
        // As the head chip says it; the ONRC code beside it for an agent that compares.
        registryStatus: statusText(model),
        registryStatusCode: model.status.code,
        recordedYear: model.recordedYear,
        // ANAF's fiscal code: a source observation, not a main activity (the page's activities band says so).
        fiscalCaen: model.mainActivity ? { code: model.mainActivity.code, label: model.mainActivity.label, source: 'ANAF' } : null,
      },
      latest: latest
        ? {
            year: latest.fiscalYear,
            turnover: at(model.series.turnover, latest.fiscalYear),
            ...bottomLine(model, latest.fiscalYear),
            employees: at(model.series.employees, latest.fiscalYear),
          }
        : null,
      // No figure heads the page, yet its chart has years: never read as "filed nothing".
      ...(!latest && yearRowsOf(model).length > 0 ? { latestNote: 'statements published only on the IFRS form: see get_company_financials' } : {}),
      publicMoney: moneyUnread(model) ?? {
        receipts: money.flows
          .filter((flow) => flow.receipt)
          .map((flow) => ({ instrument: flow.flowType, total: flow.total, count: flow.count, ...(flow.flowType === 'direct_acquisition' && money.oldPortal ? OLD_PORTAL : {}) })),
        directPurchasesPeriod: directPeriodOf(model, context.procurement),
        pnrrCommitments: commitmentsOf(model),
      },
      currency: 'RON',
      url: pageUrl(),
      markdownUrl: pageUrl({}, true),
    }
  }

  const financials = async () => {
    const model = readModel()
    if (!model) return { status: 'unavailable' }
    return {
      status: 'ready',
      currency: 'RON',
      // The chart's own years, from the first statement to the last: a year with none is a gap (nulls), never a zero.
      years: yearRowsOf(model).map((row) => ({
        year: row.year,
        turnover: row.turnover,
        ...(row.ifrsFile ? { netResult: row.net.value } : bottomLine(model, row.year)),
        employees: row.employees,
        publisher: row.publisher ? (PUBLISHERS[row.publisher] ?? row.publisher) : null,
        ...(row.form === 'ifrs' ? { form: 'IFRS' } : {}),
      })),
    }
  }

  const publicMoney = async () => {
    const model = readModel()
    if (!model) return { status: 'unavailable' }
    const unread = moneyUnread(model)
    if (unread) return unread
    const { money } = model
    const procurement = context.procurement
    // No year with a direct purchase: no directPurchases field, never a row of zeros (CSEO-034).
    const direct = money.byYear.some((year) => year.direct !== 0 || year.unpublished.includes('direct'))
    // Records without one published amount: null, never the 0 the chart draws.
    const amount = (year: MoneyYear, kind: MoneyKind) => (year.unpublished.includes(kind) ? null : year[kind])
    const payers =
      procurement.status === 'pending'
        ? { status: 'loading' }
        : procurement.status === 'failed'
          ? { status: 'unreadable' }
          : payersOf(procurement.read, recordUrl)
    return {
      status: 'ready',
      currency: 'RON',
      directPurchasesPeriod: directPeriodOf(model, context.procurement),
      byYear: money.byYear
        .filter((year) => direct || year.contracts !== 0 || year.other !== 0 || year.otherZero || year.unpublished.length > 0)
        .map((year) => ({
          year: year.year,
          contracts: amount(year, 'contracts'),
          // Null before the period direct purchases are counted for: not included, never zero.
          ...(direct ? { directPurchases: money.directPurchases && year.year < money.directPurchases.fromYear ? null : amount(year, 'direct') } : {}),
          other: amount(year, 'other'),
          ...(year.withoutAmount > 0 ? { recordsWithoutAmount: year.withoutAmount } : {}),
          partial: money.openYears.includes(year.year),
        })),
      // Receipts the source gives no year for: in no year above.
      ...(money.undated.count > 0
        ? { undated: { amount: money.undated.count > money.undated.unvalued ? money.undated.total : null, records: money.undated.count, recordsWithoutAmount: money.undated.withoutAmount } }
        : {}),
      pnrrCommitments: (() => {
        const commitments = commitmentsOf(model)
        return commitments ? { ...commitments, note: 'obligations, not payments; never added to the payments' } : null
      })(),
      payers,
    }
  }

  return [
    {
      name: 'get_company_summary',
      title: 'Company summary',
      description:
        'The company this page shows: name, CUI, legal form, place, registry status, ANAF’s fiscal CAEN code (a source observation), its latest filed year (turnover, net result or else an admitted net profit, employees, in RON) and public money by instrument, with PNRR commitments apart. Also the page and markdown addresses.',
      inputSchema: SCHEMAS.none,
      annotations: { readOnlyHint: true, untrustedContentHint: true },
      execute: async (input) => {
        parse(NO_INPUT, input)
        return summary()
      },
    },
    {
      name: 'get_company_financials',
      title: 'Company financial statements by year',
      description:
        'Every year from the company’s first filed statement to its last: turnover, net result and employees (RON), with the publisher (ANAF or the Ministry of Finance). Where the net result is held, netProfit is the profit the company reported, never a net result. A year with no figure has nulls, not zeros. form: IFRS marks a year published on that form.',
      inputSchema: SCHEMAS.none,
      annotations: { readOnlyHint: true, untrustedContentHint: true },
      execute: async (input) => {
        parse(NO_INPUT, input)
        return financials()
      },
    },
    {
      name: 'get_company_public_money',
      title: 'Company public money',
      description:
        'Public money recorded for the company, by year: contract awards, direct purchases and other receipts (PNRR, budget). A year not complete yet is partial; an amount not published is null (recordsWithoutAmount); receipts without a year are in undated; PNRR commitments apart. Also the SEAP buyers (`payers`) and the newest records with their on-site links, "loading" until the page has read them. SEAP amounts are what was awarded, not what was paid. The buyers’ records are counted separately.',
      inputSchema: SCHEMAS.none,
      annotations: { readOnlyHint: true, untrustedContentHint: true },
      execute: async (input) => {
        parse(NO_INPUT, input)
        return publicMoney()
      },
    },
    {
      name: 'show_company_payments',
      title: 'Show contracts or direct purchases',
      description:
        'Switches the page’s public-money list to contract awards (contracte) or direct purchases (achizitii-directe), as its own toggle does. Returns the page’s new address and the list it shows: the one asked if the company has it, else the other, null for none, "loading" while the page reads SEAP.',
      inputSchema: SCHEMAS.payments,
      execute: async (input) => {
        const { plati } = parse(PaymentsInput, input)
        const procurement = context.procurement
        const grains = procurement.status === 'ready' ? paymentGrainsOf(procurement.read) : null
        // The company's first list is the page's default: left out of the address, as the page's toggle leaves it.
        const asked = grains && plati === grains[0] ? undefined : plati
        context.choose({ plati: asked })
        // The page falls back to the first list the company has (`effectiveGrain`): the answer says which one it shows.
        const shows = grains ? effectiveGrain(grains, plati) : procurement.status === 'pending' ? 'loading' : null
        return { url: `${pageUrl({ ...context.search, plati: asked })}#bani-publici`, shows }
      },
    },
  ]
}

/** PNRR commitments as the page counts them: with no published value, a count and a null total, never left out as none; and the day of the ministry's list they come from, null when not known. */
function commitmentsOf(model: CompanyProfileModel): { readonly total: number | null; readonly count: number; readonly listDay: string | null } | null {
  const { total, count, listDay } = model.money.commitments
  return count > 0 ? { total: total > 0 ? total : null, count, listDay } : null
}

/** The period direct purchases are counted for, as the page says it: that none is shown only once its SEAP read lists none either. */
function directPeriodOf(model: CompanyProfileModel, procurement: CompanyToolsProcurement) {
  const { directPurchases } = model.money
  if (!directPurchases) return null
  const period = { from: directPurchases.fromYear, through: directPurchases.through, note: 'earlier years are not in the totals' }
  return !directPurchases.shown && procurement.status === 'ready' && !paymentGrainsOf(procurement.read).includes('achizitii-directe')
    ? { ...period, note: 'no direct purchases are shown for this company in this period; earlier years are not included' }
    : period
}

/**
 * The buyers, as the page's SEAP part lists them: direct purchases only where the page has a tab for them. Each
 * record with its kind as the row labels it and the record page its row links to (webmcp-procurement-07).
 */
function payersOf(read: CompanyProcurementRead, recordUrl: (row: ProcurementRecordRow) => string) {
  const record = (row: ProcurementRecordRow) => ({
    date: row.date,
    kind: row.grain === 'direct_acquisition' ? 'direct-purchase' : row.framework ? 'framework-agreement' : 'contract-award',
    buyer: row.authority.name,
    buyerCui: row.authority.cui,
    title: row.title,
    // A framework agreement's amount is its ceiling: none here, as on the page.
    valueRon: row.framework ? null : row.valueRon,
    url: recordUrl(row),
  })
  const contracts =
    read.contracts.status === 'failed'
      ? { status: 'unreadable' }
      : read.contracts.value === null
        ? { status: 'none-listed' }
        : { status: 'ready', count: read.contracts.value.count, dataAsOf: read.contracts.value.awardsAsOf, newest: read.contracts.value.recent.map(record) }
  if (!paymentGrainsOf(read).includes('achizitii-directe')) return { status: 'ready', contracts }
  const direct = read.directAcquisitions
  const directPurchases =
    direct.status === 'failed'
      ? { status: 'unreadable' }
      : {
          status: 'ready',
          count: direct.value.stats.count,
          countInTotals: direct.value.stats.withValue,
          ...(direct.value.stats.firstMonth && direct.value.stats.lastMonth && holdsOldPortal(direct.value.stats.firstMonth, direct.value.stats.lastMonth) ? OLD_PORTAL : {}),
          topBuyers: direct.value.topAuthorities.map((row) => ({ name: row.name, cui: row.cui, amountRon: row.amountRon, count: row.count })),
          newest: direct.value.recent.map(record),
        }
  return { status: 'ready', contracts, directPurchases }
}
