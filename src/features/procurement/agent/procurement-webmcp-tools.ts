import { contractAwardPath } from '../lib/record-path'
import { z } from 'zod'
import type { WebMcpTool } from '@/lib/webmcp/model-context'
import { awardYearOf } from '../lib/contract-award-context'
import { caPartyLabel, caWinnerLinkOf, type CaPartyShown, type ContractAward } from '../lib/contract-award-model'
import { offersHintText } from '../lib/contract-award-text'
import { isAttempt, isPurchase, type DirectPurchase, type DpParty } from '../lib/direct-purchase-model'
import { reportedApartOf } from '../lib/direct-purchase-value'
import { linkedYear } from '../lib/profile-period'

/**
 * The Procurement WebMCP tools (contract C11; webmcp-procurement-07): the first journey from a buyer or a supplier to
 * one award or direct purchase and its SEAP evidence, on the site's own pages. The analytics page's two tools are in
 * `procurement-analytics-webmcp-tools.ts`; this module holds what they share and the record pages' reader:
 *
 * On `/procurement/contract-awards/$id` and `/procurement/direct-acquisitions/$id`, `get_procurement_record` reads the
 * record the page shows.
 *
 * Every output carries only what the page prints (C13): a supplier the page withholds (D6) stays withheld, with no code;
 * amounts keep their basis apart (a counted purchase, an award, a ceiling, an estimate) and none is a payment. Names come
 * from SEAP as spelled there, so the readers are `untrustedContentHint`.
 */

export type Locale = 'ro' | 'en'

// ── shared ───────────────────────────────────────────────────────────────────

export const NO_INPUT = z.object({}).strict()

export function jsonSchema(schema: z.ZodType): Readonly<Record<string, unknown>> {
  return z.toJSONSchema(schema, { io: 'input' }) as Readonly<Record<string, unknown>>
}

export const NO_INPUT_SCHEMA = jsonSchema(NO_INPUT)

/** The input as the schema reads it; an error that names each field to fix. */
export function parse<T>(schema: z.ZodType<T>, input: unknown): T {
  const result = schema.safeParse(input ?? {})
  if (!result.success) throw new Error(`Invalid input: ${result.error.issues.map((issue) => `${issue.path.join('.') || 'input'} ${issue.message}`).join('; ')}`)
  return result.data
}

/**
 * An on-site address: the language the address names (`?lang=ro` or `?lang=en`) is kept; with none named, an English
 * reader's links say English and a Romanian reader's say nothing (the site's default).
 */
export function siteLink(siteUrl: string, path: string, addressLang: Locale | null | undefined, locale: Locale): string {
  const lang = addressLang ?? (locale === 'en' ? 'en' : null)
  return `${siteUrl}${path}${lang ? `${path.includes('?') ? '&' : '?'}lang=${lang}` : ''}`
}

export { contractAwardPath }

// ── a record's page ─────────────────────────────────────────────────────────────

export type ContractAwardPageRead =
  | { readonly status: 'loading' }
  | { readonly status: 'error' }
  /** The API serves no contract awards now. */
  | { readonly status: 'unavailable-now' }
  | { readonly status: 'not-found' }
  /** Awarded before the published window's first day (`floor`, when the API names it). */
  | { readonly status: 'not-published-yet'; readonly floor: string | null }
  | { readonly status: 'ready'; readonly award: ContractAward }

export type DirectPurchasePageRead =
  | { readonly status: 'loading' }
  | { readonly status: 'error' }
  /** A release id while the API does not serve the release. */
  | { readonly status: 'unavailable-now' }
  | { readonly status: 'not-found' }
  | { readonly status: 'ready'; readonly purchase: DirectPurchase }

/** What a record page holds: the id in its address, and its read. */
export type ProcurementRecordPageState = {
  readonly id: string
} & ({ readonly kind: 'contract-award'; readonly read: ContractAwardPageRead } | { readonly kind: 'direct-purchase'; readonly read: DirectPurchasePageRead })

export type ProcurementRecordToolsContext = {
  readonly siteUrl: string
  readonly locale: Locale
  readonly addressLang: Locale | null
} & ProcurementRecordPageState

/** The most lots a contract award's reader lists. */
export const RECORD_LOTS_MAX = 10

const CA_PARTY_KIND: Readonly<Record<CaPartyShown['kind'], string>> = {
  company: 'company',
  masked: 'masked-person',
  code: 'code-only',
  withheld: 'withheld',
  unidentified: 'unidentified',
  foreign: 'foreign',
}

/** The source flags the award's page has words for, by code. */
const CA_FLAGS: Readonly<Record<string, string>> = {
  foreign_equivalent: 'converted-from-published-currency',
  native_disagreement: 'published-values-disagree',
  zero: 'published-value-zero',
  negative: 'published-value-negative',
}

export function buildProcurementRecordTools(context: ProcurementRecordToolsContext): readonly WebMcpTool[] {
  const { siteUrl, locale, addressLang } = context
  const link = (path: string) => siteLink(siteUrl, path, addressLang, locale)

  /** A party as the award's page says it: its label, the code only where the label says it, a link only where the page links, on the award's year. */
  const caPartyOut = (shown: CaPartyShown & { readonly authority?: boolean }, role: 'buyer' | 'winner', year: number | null, disclosed: boolean | null = null) => {
    const code = shown.kind === 'masked' || shown.kind === 'code' ? shown.code : shown.kind === 'company' && shown.name === null ? shown.code : null
    const winnerLink = role === 'winner' ? caWinnerLinkOf(shown, disclosed) : null
    const pageYear = linkedYear(winnerLink?.to ?? 'institution', year)
    const onYear = pageYear === undefined ? '' : `?year=${pageYear}`
    const url =
      role === 'buyer' && shown.kind === 'company' && shown.authority === true && shown.code
        ? link(`/procurement/institutions/${shown.code}${onYear}`)
        : winnerLink?.to === 'supplier'
          ? link(`/procurement/suppliers/${winnerLink.code}${onYear}`)
          : winnerLink?.to === 'winner'
            ? link(`/procurement/contract-awards/winners/${winnerLink.code}${onYear}`)
            : null
    return {
      kind: role === 'buyer' && shown.kind === 'company' && shown.authority === true ? 'institution' : CA_PARTY_KIND[shown.kind],
      label: caPartyLabel(shown, role),
      cui: code,
      // As the page says beside it: the name is SEAP's, checked in no public register.
      ...(shown.kind === 'company' && shown.fromSeap ? { nameSource: 'SEAP' } : {}),
      ...(shown.kind === 'foreign' ? { country: shown.country } : {}),
      url,
    }
  }

  const awardOut = (award: ContractAward) => {
    const consortium = award.winnerCount > 1 || award.flags.includes('joint_win')
    const year = awardYearOf(award)
    return {
      status: 'ready',
      type: 'contract-award',
      recordId: award.recordId,
      url: link(contractAwardPath(award.recordId)),
      // standalone: an ordinary contract; call-off: a contract under a framework agreement; framework-agreement: the agreement.
      contractKind: award.contractKind === 'framework_agreement' ? 'framework-agreement' : award.contractKind === 'call_off' ? 'call-off' : award.contractKind === 'ordinary' ? 'standalone' : 'unknown',
      // Null when SEAP publishes none: the page then names the award by its category.
      title: award.title,
      cpvCode: award.cpvCode,
      buyer: award.buyer === null ? null : caPartyOut(award.buyer, 'buyer', year),
      winners: award.winners.map((winner) => caPartyOut(winner.shown, 'winner', year, winner.disclosed)),
      // The names could not be read for this answer: no winner carries a code or a name.
      winnersUnnamed: award.winnersUnnamed,
      consortium,
      // Offers received for the whole contract, as SEAP reports them (null: not known), and the page's hint on the number.
      offersReceived: award.offersReceived,
      offersNote: offersHintText(award),
      awardDate: award.awardDay,
      publicationDate: award.publicationDay,
      noticeNumber: award.noticeNo,
      amount: {
        // framework-ceiling: the most the agreement may spend, not an award; awarded-value: the amount awarded.
        basis: award.ceiling ? 'framework-ceiling' : 'awarded-value',
        valueRon: award.amountLei,
        publishedAmount: award.nativeAmount,
        publishedCurrency: award.currency,
        vat: award.vatBasis === 'excluded' || award.vatBasis === 'included' ? award.vatBasis : 'not-stated',
        // Under review, or without a published amount: shown, in no total.
        inTotals: award.counted,
        // A consortium's award: the whole contract's amount; SEAP publishes no member's share.
        wholeContractOfConsortium: consortium,
        sourceFlags: award.flags.flatMap((flag) => {
          const code = CA_FLAGS[flag]
          return code ? [code] : []
        }),
        isPayment: false,
      },
      // The latest reported price change, never added to the amount.
      latestPriceChange: award.changeLei === null ? null : { changeRon: award.changeLei, publishedOn: award.changeDay },
      lots: {
        total: award.lots.length,
        // Each lot's value is the notice's estimate, not the award; lots are not added up.
        rows: award.lots.slice(0, RECORD_LOTS_MAX).map((lot) => ({
          number: lot.number,
          title: lot.title,
          cpvCode: lot.cpvCode,
          estimatedValue: lot.estimatedValue,
          currency: lot.currency,
          euFunded: lot.euFunded,
          cancelled: lot.cancelled,
        })),
        truncated: award.lots.length > RECORD_LOTS_MAX,
      },
      source: { name: 'SEAP', url: award.sourceUrl, dataAsOf: award.awardsAsOf },
    }
  }

  // D6: a withheld supplier has no name and no code here, as on the page.
  const dpPartyOut = (party: DpParty) => (party.withheld ? { name: null, cui: null, withheld: party.withheld } : { name: party.name || null, cui: party.cui, withheld: null })

  const purchaseOut = (purchase: DirectPurchase) => {
    const money = purchase.money
    const reported = money === null ? null : reportedApartOf(money)
    const report = { reportedValue: reported, reportedBasis: reported === null ? null : 'currency-and-vat-unconfirmed' }
    const amount =
      money === null
        ? {
            // The legacy page distinguishes a checked purchase, an offer and a record with unknown outcome.
            basis: purchase.value === null ? null : isPurchase(purchase.outcome) ? 'checked-value-ron-excluding-vat' : isAttempt(purchase.outcome) ? 'offer-ron-excluding-vat' : 'seap-value-ron-excluding-vat',
            valueRon: purchase.value,
            unverifiedValue: purchase.unverifiedValue,
            unverifiedBasis: purchase.unverifiedValue === null ? null : 'failed-value-checks',
            estimateRon: purchase.estimate,
            inTotals: null,
            isPayment: false,
          }
        : money.kind === 'not-counted'
          ? { basis: 'reported-value-not-counted', valueRon: null, ...report, inTotals: false, notCountedReason: money.reason.code, rule: money.rule?.code ?? null, isPayment: false }
          : {
              basis: money.kind === 'corrected' ? 'corrected-value-ron-excluding-vat' : 'counted-value-ron-excluding-vat',
              valueRon: money.value,
              // The portal's reported value, where the page shows it apart from the counted one.
              ...report,
              inTotals: true,
              rule: money.kind === 'corrected' ? (money.rule?.code ?? null) : null,
              ...(money.kind === 'counted' && money.symbolic ? { symbolicPrice: true } : {}),
              isPayment: false,
            }
    const cpvLabel = purchase.cpv === null ? null : locale === 'en' ? (purchase.cpv.label.en ?? purchase.cpv.label.ro) : (purchase.cpv.label.ro ?? purchase.cpv.label.en)
    return {
      status: 'ready',
      type: 'direct-purchase',
      recordId: purchase.id,
      seapCode: purchase.code,
      url: link(`/procurement/direct-acquisitions/${purchase.id}`),
      title: purchase.title,
      // The institution's title is withheld until its review: the title shown is the category's label.
      titleIsCategoryLabel: purchase.withheldText.title,
      // accepted or reported: a purchase; refused, expired, a side's refusal or lapse, stopped: an attempt; unknown: not said.
      outcome: purchase.outcome.kind,
      // Null where SEAP does not say how it ended: neither a purchase nor an attempt.
      isPurchase: isPurchase(purchase.outcome) ? true : isAttempt(purchase.outcome) ? false : null,
      cpv: purchase.cpv === null ? null : { code: purchase.cpv.code, label: cpvLabel },
      buyer: dpPartyOut(purchase.authority),
      supplier: dpPartyOut(purchase.supplier),
      publishedOn: purchase.published,
      finalizedOn: purchase.finalized,
      amount,
      source: {
        name: 'SEAP',
        // page: the purchase's page on e-licitatie.ro; export: SEAP's quarterly report on data.gov.ro; none: SEAP names no page.
        kind: purchase.source.kind,
        url: purchase.source.kind === 'none' ? null : purchase.source.url,
        file: purchase.source.kind === 'export' ? purchase.source.file : null,
        alsoPublishedIn: purchase.alsoIn,
        dataAsOf: purchase.dataAsOf,
      },
      // A names read failed: the record's own names stand.
      partial: purchase.partial,
    }
  }

  const readRecord = () => {
    if (context.kind === 'contract-award') {
      const read = context.read
      if (read.status === 'ready') return awardOut(read.award)
      if (read.status === 'not-published-yet') return { status: read.status, type: context.kind, recordId: context.id, publishedFrom: read.floor }
      return { status: read.status, type: context.kind, recordId: context.id }
    }
    const read = context.read
    if (read.status === 'ready') return purchaseOut(read.purchase)
    return { status: read.status, type: context.kind, recordId: context.id }
  }

  return [
    {
      name: 'get_procurement_record',
      title: 'Procurement record on this page',
      description:
        'Reads the contract award or direct purchase this page shows: SEAP record ID and code, type, title, buyer, supplier or winners (withheld when the site does not name them), dates, CPV, the amount with its basis (awarded value, framework ceiling, counted or reported purchase value; VAT as stated; never a payment), price change, lots, and the SEAP source link. Also loading, not-found, not-published-yet or unavailable-now.',
      inputSchema: NO_INPUT_SCHEMA,
      annotations: { readOnlyHint: true, untrustedContentHint: true },
      execute: async (input) => {
        parse(NO_INPUT, input)
        return readRecord()
      },
    },
  ]
}
