import { useQuery } from '@tanstack/react-query'
import { z } from 'zod'
import type { ContractAward } from '@/features/procurement/lib/contract-award-model'
import { cpvKey } from '@/features/procurement/lib/direct-purchase-model'
import { DIRECT_COMPARABLE_FROM } from '@/features/procurement/lib/home-model'
import { DA_QUERY_CACHE } from '@/features/procurement/lib/disclosure-cache'
import { graphqlQuery } from '@/lib/graphql/graphql-client'
import { AWARD_ROW_FIELDS, awardRowOf, awardRowSchema, isCeiling, MARK_FIELDS, marksOf, marksSchema } from '../shared/award-rows'
import { institutionYear, isRankable, noticeRecords, offersYear, pairOf, readableWinners, type InstitutionYear, type NoticeRecords, type OffersYear, type Pair } from './model'

/**
 * What the page reads beside the award, in the browser, each part on its own:
 * a part that fails says so in its place and the rest stands. Every read is a
 * first page or an aggregate, open to every reader. A read its award does not
 * allow (`can…`) has no part on the page at all.
 */

const PAGE = 50

/**
 * The year twice: the analysis answers one population (contracts and orders,
 * or framework agreements) with its total; the institution's own list alone
 * says how many offers each contract drew.
 */
const YEAR_QUERY = /* GraphQL */ `
  query PrototypeAwardYear($cui: String!, $from: Date, $to: Date, $scope: ProcurementAnalysisScopeInput!, $size: Int) {
    marks: procurementRecords(scope: $scope, sort: value_desc, pageSize: $size) { ${MARK_FIELDS} }
    list: procurementContractAwards(buyerFiscalCode: $cui, from: $from, to: $to, sort: amountDesc, pageSize: $size) { total items { contractKind offersReceived } }
  }
`
const yearSchema = z.object({
  marks: marksSchema,
  list: z.object({ total: z.number(), items: z.array(z.object({ contractKind: z.string().nullable(), offersReceived: z.number().nullable() })) }),
})

export interface AwardYear {
  /** Null when the analysis abstains: nothing is said of the year. */
  readonly year: InstitutionYear | null
  /** The year's ordinary contracts by the offers they drew; null when the year is longer than a page, or there is little to compare. */
  readonly offers: OffersYear | null
}

/** The institution's code when it is an authority: a buyer that is a person, or of unknown kind, is never read by code. */
export function buyerCodeOf(award: ContractAward): string | null {
  return award.buyer?.kind === 'company' && award.buyer.authority ? award.buyer.code : null
}

/** The institution's year can be read: an authority, and a dated award. */
export const canReadYear = (award: ContractAward) => buyerCodeOf(award) !== null && award.awardDay !== null

/** The institution's year around the award: its largest records, up to a page of them. */
export function useInstitutionYear(award: ContractAward) {
  const cui = buyerCodeOf(award)
  const day = award.awardDay
  return useQuery({
    queryKey: ['prototype', 'contract-award', 'year', award.recordId],
    enabled: canReadYear(award),
    ...DA_QUERY_CACHE,
    queryFn: async ({ signal }): Promise<AwardYear> => {
      const year = Number(day!.slice(0, 4))
      // Without a role the analysis counts purchases: ordinary contracts and orders, never a ceiling.
      const scope = { grain: 'contract', year, authorityCui: cui, ...(isCeiling(award.contractKind) ? { frameworkRole: 'framework_ceiling' } : {}) }
      const raw = yearSchema.parse(await graphqlQuery(YEAR_QUERY, { cui, from: `${year}-01-01`, to: `${year}-12-31`, scope, size: PAGE }, { operationName: 'PrototypeAwardYear', signal }))
      const marks = marksOf(raw.marks)
      return {
        // An award that may not stand in a ranking has no place in it, whatever the list holds.
        year: marks ? institutionYear({ id: isRankable(award) ? award.recordId : null, year, marks }) : null,
        offers: offersYear({ rows: raw.list.items.map((item) => ({ kind: item.contractKind, offers: item.offersReceived })), total: raw.list.total, kind: award.contractKind }),
      }
    },
  })
}

const NOTICE_LIMIT = 40

/** The notice's own number in a record's id (`<source>:ca:<notice>:<contract>`). */
const noticeOf = (id: string) => id.split(':')[2] ?? null

/**
 * The records of the award's notice. No list can be asked for by notice yet,
 * so the prototype reads the institution's records of the same category, keeps
 * the ones whose id names this notice, and reads those. Not for the page:
 * a notice's lots in another category are missed (design doc, „What the API
 * should add").
 */
export function useNotice(award: ContractAward) {
  const cui = buyerCodeOf(award)
  const code = cpvKey(award.cpvCode)
  return useQuery({
    queryKey: ['prototype', 'contract-award', 'notice', award.recordId],
    enabled: cui !== null && code !== null,
    ...DA_QUERY_CACHE,
    queryFn: async ({ signal }): Promise<NoticeRecords | null> => {
      const found = z.object({ list: z.object({ total: z.string().nullable(), items: z.array(z.object({ id: z.string() })) }) }).parse(
        await graphqlQuery('query PrototypeAwardNoticeIds($scope: ProcurementAnalysisScopeInput!, $size: Int) { list: procurementRecords(scope: $scope, sort: value_desc, pageSize: $size) { total items { id } } }', { scope: { grain: 'contract', frameworkRole: 'all', authorityCui: cui, cpvCode: code }, size: PAGE }, { operationName: 'PrototypeAwardNoticeIds', signal }),
      )
      const ids = found.list.items.map((item) => item.id).filter((id) => noticeOf(id) === noticeOf(award.recordId))
      if (Number(found.list.total) > PAGE || ids.length < 2 || ids.length > NOTICE_LIMIT) return null
      const query = `query PrototypeAwardNotice(${ids.map((_, i) => `$r${i}: ID!`).join(', ')}) { ${ids.map((_, i) => `r${i}: procurementContractAward(recordId: $r${i}) { record { ${AWARD_ROW_FIELDS} } }`).join(' ')} }`
      const raw = z.record(z.string(), z.object({ record: awardRowSchema })).parse(await graphqlQuery(query, Object.fromEntries(ids.map((id, i) => [`r${i}`, id])), { operationName: 'PrototypeAwardNotice', signal }))
      return noticeRecords(Object.values(raw).map(({ record }) => awardRowOf(record)))
    },
  })
}

const roleOf = (kind: string | null) => (isCeiling(kind) ? 'framework_ceiling' : kind === 'call_off' ? 'call_off' : 'standalone')

export interface CategoryPlace {
  /** The kind of purchase compared with, by its official name in both languages. */
  readonly name: { readonly ro: string | null; readonly en: string | null } | null
  readonly total: number
  /** The page's year. */
  readonly year: number
  /** Among the first 50 by value; null when it is not one of them. */
  readonly rank: number | null
}

const PLACE_QUERY = /* GraphQL */ `
  query PrototypeAwardPlace($scope: ProcurementAnalysisScopeInput!, $codes: [String!]!, $size: Int) {
    records: procurementRecords(scope: $scope, sort: value_desc, pageSize: $size) { total items { id } }
    names: procurementCpvCodes(codes: $codes) { cpvCode labelRo labelEn }
  }
`

/** The award among every contract of its kind, in the country, in its year: its CPV class, or its division where the code stops there. */
export function useCategoryPlace(award: ContractAward) {
  const code = cpvKey(award.cpvCode)
  return useQuery({
    queryKey: ['prototype', 'contract-award', 'place', award.recordId],
    enabled: code !== null && award.awardDay !== null && isRankable(award),
    ...DA_QUERY_CACHE,
    queryFn: async ({ signal }): Promise<CategoryPlace | null> => {
      const hasClass = code![3] !== '0'
      const level = hasClass ? { cpvClass: `${code!.slice(0, 4)}0000` } : { cpvDivision: code!.slice(0, 2) }
      const named = hasClass ? `${code!.slice(0, 4)}0000` : `${code!.slice(0, 2)}000000`
      const raw = z
        .object({ records: z.object({ total: z.string().nullable(), items: z.array(z.object({ id: z.string() })) }), names: z.array(z.object({ cpvCode: z.string(), labelRo: z.string().nullable(), labelEn: z.string().nullable() })) })
        .parse(await graphqlQuery(PLACE_QUERY, { scope: { grain: 'contract', year: Number(award.awardDay!.slice(0, 4)), frameworkRole: roleOf(award.contractKind), ...level }, codes: [named], size: PAGE }, { operationName: 'PrototypeAwardPlace', signal }))
      // No total: the analysis abstains, and nothing is said of the category.
      if (raw.records.total === null) return null
      const at = raw.records.items.findIndex((item) => item.id === award.recordId)
      const name = raw.names[0]
      return { name: name ? { ro: name.labelRo, en: name.labelEn } : null, total: Number(raw.records.total), year: Number(award.awardDay!.slice(0, 4)), rank: at < 0 ? null : at + 1 }
    },
  })
}

/** SEAP's procedures, as the analysis names them. */
const PROCEDURES = ['Licitatie deschisa', 'Procedura simplificata', 'Negociere fara publicare prealabila', 'Norme proprii (Anexa 2)', 'Licitatie deschisa accelerata', 'Licitatie restransa', 'Procedura competitiva cu negociere', 'Procedura simplificata proprie', 'Cerere de oferta', 'Licitatie restransa accelerata'] as const

/**
 * How the award was made. The record does not say it yet, so the prototype
 * asks the analysis which procedure's list holds it. Not for the page: there
 * the record itself must carry its procedure (design doc, „What the API should
 * add").
 */
export function useProcedureOf(award: ContractAward) {
  const cui = buyerCodeOf(award)
  const code = cpvKey(award.cpvCode)
  return useQuery({
    queryKey: ['prototype', 'contract-award', 'procedure', award.recordId],
    enabled: cui !== null && code !== null && award.awardDay !== null,
    ...DA_QUERY_CACHE,
    queryFn: async ({ signal }): Promise<string | null> => {
      const month = award.awardDay!.slice(0, 7)
      const scope = { grain: 'contract', from: month, to: month, frameworkRole: roleOf(award.contractKind), authorityCui: cui, cpvCode: code }
      const query = `query PrototypeAwardProcedure(${PROCEDURES.map((_, i) => `$p${i}: ProcurementAnalysisScopeInput!`).join(', ')}) { ${PROCEDURES.map((_, i) => `p${i}: procurementRecords(scope: $p${i}, pageSize: ${PAGE}) { items { id } }`).join(' ')} }`
      const raw = z.record(z.string(), z.object({ items: z.array(z.object({ id: z.string() })) })).parse(
        await graphqlQuery(query, Object.fromEntries(PROCEDURES.map((procedureType, i) => [`p${i}`, { ...scope, procedureType }])), { operationName: 'PrototypeAwardProcedure', signal }),
      )
      return PROCEDURES.find((_, i) => raw[`p${i}`]?.items.some((item) => item.id === award.recordId)) ?? null
    },
  })
}

const seriesSchema = z.array(z.object({ points: z.array(z.object({ bucket: z.string(), value: z.string().nullable() })), meta: z.object({ answerability: z.string() }) }))
const PAIR_LIMIT = 4

/** The dealings can be read: an authority, and a winner the supplier pages show. */
export const canReadPairs = (award: ContractAward) => buyerCodeOf(award) !== null && readableWinners(award).length > 0

/** Each such winner's dealings with the institution since 2018, by year; a winner whose figures the API withholds is left out. */
export function usePairs(award: ContractAward) {
  const cui = buyerCodeOf(award)
  const winners = readableWinners(award).slice(0, PAIR_LIMIT)
  const year = award.awardsAsOf ? Number(award.awardsAsOf.slice(0, 4)) : new Date().getFullYear()
  return useQuery({
    queryKey: ['prototype', 'contract-award', 'pairs', award.recordId, winners.map(({ code }) => code).join(',')],
    enabled: canReadPairs(award),
    ...DA_QUERY_CACHE,
    queryFn: async ({ signal }): Promise<readonly { readonly code: string; readonly pair: Pair }[]> => {
      const variables = Object.fromEntries(
        winners.flatMap(({ code }, i) => [
          [`a${i}`, { grain: 'contract', frameworkRole: 'all', authorityCui: cui, supplierCui: code }],
          [`f${i}`, { grain: 'contract', frameworkRole: 'framework_ceiling', authorityCui: cui, supplierCui: code }],
          [`d${i}`, { grain: 'direct_acquisition', authorityCui: cui, supplierCui: code }],
        ]),
      )
      const series = (alias: string, scope: string, measure: string) => `${alias}: procurementSeries(scope: $${scope}, bucket: year, measure: ${measure}) { points { bucket value } meta { answerability disclosureKey } }`
      // The purchases that count: `recordCount` holds refused and expired ones too, and the lei do not.
      const query = `query PrototypeAwardPairs(${Object.keys(variables).map((key) => `$${key}: ProcurementAnalysisScopeInput!`).join(', ')}) { ${winners
        .map((_, i) => [series(`a${i}`, `a${i}`, 'recordCount'), series(`f${i}`, `f${i}`, 'recordCount'), series(`d${i}`, `d${i}`, 'withValueCount'), series(`l${i}`, `d${i}`, 'valueAwardedSum')].join(' '))
        .join(' ')} }`
      const raw = z.record(z.string(), seriesSchema).parse(await graphqlQuery(query, variables, { operationName: 'PrototypeAwardPairs', signal }))
      // No block is no answer: withheld, never „none".
      const of = (key: string) => ({ points: raw[key]?.[0]?.points ?? [], answerability: raw[key]?.[0]?.meta.answerability ?? 'abstained' })
      return winners.flatMap(({ code }, i) => {
        const pair = pairOf({ all: of(`a${i}`), frameworks: of(`f${i}`), direct: of(`d${i}`), directLei: of(`l${i}`), from: DIRECT_COMPARABLE_FROM, to: year })
        return pair ? [{ code, pair }] : []
      })
    },
  })
}
