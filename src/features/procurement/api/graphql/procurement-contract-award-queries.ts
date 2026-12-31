import { z } from 'zod'
import { clientSourceUrlSchema } from '@/lib/outside-source-url-schema'

/**
 * Contract awards served from procurement v3 (PROC-KB0Z step 1): a buyer's
 * counts, a page of its records and one record with its winners and lots
 * (server `ca-records-schema.ts`). Each field reads its own snapshot and says
 * its `dataAsOf`; every answer is no-store at the API, as winner codes and
 * names can be withdrawn without it moving.
 *
 * `dataAsOf` moves with every write at the API: it only tells whether two
 * answers are of one snapshot. The day the award data is from, the one date a
 * reader is shown, is `awardsAsOf`.
 *
 * `disclosureKey` is selected under its own name, never under `meta`: the
 * client's D6 key watch (`disclosure-key.ts`) follows the direct
 * acquisitions' publication, and a contract-award answer neither moves it nor
 * is refused by it.
 */

const BUYER_FIELDS = 'fiscalCode displayKind name nameSource'
export const CA_WINNER_FIELDS = 'order displayKind fiscalCode name disclosed country groupPartner'
const WINNER_FIELDS = CA_WINNER_FIELDS
export const CA_ROW_FIELDS = `recordId contractKind valueKind additive status amountLei nativeAmount currency flags awardDay title cpvCode winnerCount winners { ${WINNER_FIELDS} }`
const ROW_FIELDS = CA_ROW_FIELDS
export const CA_WINDOW_FIELDS = 'floor from to'
const WINDOW_FIELDS = CA_WINDOW_FIELDS

export const PROCUREMENT_CONTRACT_AWARDS_QUERY = /* GraphQL */ `
  query ProcurementContractAwards($buyerFiscalCode: String!, $from: Date, $to: Date, $sort: ProcurementCaListSort, $page: Int, $pageSize: Int) {
    summary: procurementContractAwardSummary(buyerFiscalCode: $buyerFiscalCode, from: $from, to: $to) {
      dataAsOf
      disclosureKey
      window { ${WINDOW_FIELDS} }
      buyer { ${BUYER_FIELDS} }
      recordCount
      valuedCount
      identityReviewCount
      undatedCount
    }
    records: procurementContractAwards(buyerFiscalCode: $buyerFiscalCode, from: $from, to: $to, sort: $sort, page: $page, pageSize: $pageSize) {
      dataAsOf
      disclosureKey
      window { ${WINDOW_FIELDS} }
      items { ${ROW_FIELDS} }
      page
      pageSize
      total
      hasMore
      depthLimited
    }
  }
`

/** The name SEAP gives a buyer no register names (`nameSource` `portal`), for its own page. */
export const PROCUREMENT_BUYER_SEAP_NAME_QUERY = /* GraphQL */ `
  query ProcurementBuyerSeapName($buyerFiscalCode: String!) {
    summary: procurementContractAwardSummary(buyerFiscalCode: $buyerFiscalCode) { buyer { ${BUYER_FIELDS} } }
  }
`

/**
 * A winner code's counts and a page of the awards it won (a joint win
 * included), each row with its buyer. Only a code the API shows and gates has
 * them; any other is NOT_FOUND, the same whether or not it won anything.
 */
export const PROCUREMENT_WINNER_CONTRACT_AWARDS_QUERY = /* GraphQL */ `
  query ProcurementWinnerContractAwards($winnerFiscalCode: String!, $from: Date, $to: Date, $sort: ProcurementCaListSort, $page: Int, $pageSize: Int) {
    summary: procurementContractAwardWinnerSummary(winnerFiscalCode: $winnerFiscalCode, from: $from, to: $to) {
      dataAsOf
      awardsAsOf
      disclosureKey
      window { ${WINDOW_FIELDS} }
      winner { ${WINNER_FIELDS} }
      recordCount
      valuedCount
      identityReviewCount
      undatedCount
    }
    records: procurementContractAwardsByWinner(winnerFiscalCode: $winnerFiscalCode, from: $from, to: $to, sort: $sort, page: $page, pageSize: $pageSize) {
      dataAsOf
      disclosureKey
      window { ${WINDOW_FIELDS} }
      items { ${ROW_FIELDS} buyer { ${BUYER_FIELDS} } }
      page
      pageSize
      total
      hasMore
      depthLimited
    }
  }
`

export const PROCUREMENT_CONTRACT_AWARD_QUERY = /* GraphQL */ `
  query ProcurementContractAward($recordId: ID!) {
    award: procurementContractAward(recordId: $recordId) {
      awardsAsOf
      disclosureKey
      reanchored
      record {
        ${ROW_FIELDS}
        headStatus
        fxSource
        vatBasis
        amountOrigin
        changeLei
        changePublicationDay
        publicationDay
        buyer { ${BUYER_FIELDS} }
        cpvDivision
        procedureId
        noticeNo
        sourceUrl
        lotCount
        offersReceived
        offersReceivedNote
      }
      lots { lotOrder lotNumber title cpvCode estimatedValue currency isEuFunded cancelledStatus }
      descriptions { lotOrder text }
    }
  }
`

/** The official names of CPV codes, by their eight digits (no check digit): one read for the page, its lots included. */
export const PROCUREMENT_CPV_NAMES_QUERY = /* GraphQL */ `
  query ProcurementCpvNames($codes: [String!]!) {
    names: procurementCpvCodes(codes: $codes) { cpvCode labelRo labelEn }
  }
`

export const cpvNamesResponseSchema = z.object({ names: z.array(z.object({ cpvCode: z.string(), labelRo: z.string().nullable(), labelEn: z.string().nullable() })) })

export const caWindowSchema = z.object({ floor: z.string(), from: z.string(), to: z.string().nullable() })

export const caBuyerSchema = z.object({
  fiscalCode: z.string(),
  displayKind: z.string(),
  name: z.string().nullable(),
  /** `portal`: a name taken from SEAP, checked in no public register; `registry` otherwise, null with no name. */
  nameSource: z.string().nullish(),
})

export const buyerSeapNameResponseSchema = z.object({ summary: z.object({ buyer: caBuyerSchema }) })

export const caWinnerSchema = z.object({
  order: z.number().nullable(),
  displayKind: z.string(),
  fiscalCode: z.string().nullable(),
  name: z.string().nullable(),
  disclosed: z.boolean().nullable(),
  /** A foreign winner's country (ISO 3166-1 alpha-2; PROC-7MDE): read once the API serves the field, absent until then. */
  country: z.string().nullish(),
  /** Named only as a partner in a joint winner's bidding documents; null or absent: not known to be one. */
  groupPartner: z.boolean().nullish(),
})

export const caRowSchema = z.object({
  recordId: z.string(),
  contractKind: z.string().nullable(),
  valueKind: z.string(),
  additive: z.boolean(),
  status: z.string(),
  amountLei: z.string().nullable(),
  nativeAmount: z.string().nullable(),
  currency: z.string().nullable(),
  flags: z.array(z.string()),
  awardDay: z.string().nullable(),
  title: z.string().nullable(),
  cpvCode: z.string().nullable(),
  winnerCount: z.number(),
  winners: z.array(caWinnerSchema),
})

export const contractAwardsResponseSchema = z.object({
  summary: z.object({
    dataAsOf: z.string(),
    disclosureKey: z.string(),
    window: caWindowSchema,
    buyer: caBuyerSchema,
    recordCount: z.number(),
    valuedCount: z.number(),
    identityReviewCount: z.number(),
    undatedCount: z.number(),
  }),
  records: z.object({
    dataAsOf: z.string(),
    disclosureKey: z.string(),
    window: caWindowSchema,
    items: z.array(caRowSchema),
    page: z.number(),
    pageSize: z.number(),
    total: z.number(),
    hasMore: z.boolean(),
    depthLimited: z.boolean(),
  }),
})

const countsSchema = {
  dataAsOf: z.string(),
  disclosureKey: z.string(),
  window: caWindowSchema,
  recordCount: z.number(),
  valuedCount: z.number(),
  identityReviewCount: z.number(),
  undatedCount: z.number(),
}

const pageSchema = <T extends z.ZodTypeAny>(item: T) =>
  z.object({
    dataAsOf: z.string(),
    disclosureKey: z.string(),
    window: caWindowSchema,
    items: z.array(item),
    page: z.number(),
    pageSize: z.number(),
    total: z.number(),
    hasMore: z.boolean(),
    depthLimited: z.boolean(),
  })

export const winnerContractAwardsResponseSchema = z.object({
  summary: z.object({ ...countsSchema, awardsAsOf: z.string().nullish(), winner: caWinnerSchema }),
  records: pageSchema(caRowSchema.extend({ buyer: caBuyerSchema.nullable() })),
})

export const contractAwardResponseSchema = z.object({
  award: z.object({
    awardsAsOf: z.string().nullish(),
    disclosureKey: z.string(),
    reanchored: z.boolean(),
    record: caRowSchema.extend({
      headStatus: z.string().nullable(),
      fxSource: z.string().nullable(),
      vatBasis: z.string(),
      amountOrigin: z.string().nullable(),
      changeLei: z.string().nullable(),
      changePublicationDay: z.string().nullable(),
      publicationDay: z.string().nullable(),
      buyer: caBuyerSchema.nullable(),
      cpvDivision: z.string().nullable(),
      procedureId: z.string().nullable(),
      noticeNo: z.string().nullable(),
      sourceUrl: clientSourceUrlSchema,
      lotCount: z.number(),
      /** Offers the portal reports for the whole contract; null: not known. */
      offersReceived: z.number().nullable(),
      /** `often_framework_number`: a call-off, where the portal often repeats the framework agreement's number. */
      offersReceivedNote: z.string().nullable(),
    }),
    descriptions: z.array(z.object({ lotOrder: z.number().nullable(), text: z.string() })).optional(),
    lots: z.array(
      z.object({
        lotOrder: z.number(),
        lotNumber: z.string().nullable(),
        title: z.string().nullable(),
        cpvCode: z.string().nullable(),
        estimatedValue: z.string().nullable(),
        currency: z.string().nullable(),
        isEuFunded: z.boolean().nullable(),
        cancelledStatus: z.string().nullable(),
      }),
    ),
  }),
})

export type RawCaBuyer = z.infer<typeof caBuyerSchema>
export type RawCaWinner = z.infer<typeof caWinnerSchema>
export type RawCaRow = z.infer<typeof caRowSchema>
export type RawContractAwards = z.infer<typeof contractAwardsResponseSchema>
export type RawWinnerContractAwards = z.infer<typeof winnerContractAwardsResponseSchema>
export type RawContractAward = z.infer<typeof contractAwardResponseSchema>['award']

/**
 * A buyer's contract-award money (server `totals-schema.ts`, totals v2): one
 * request over the money build, one figure per value kind, never summed
 * across kinds. Labels and the explanation come from the API's label table
 * and are shown as served. The field is nullable at the root: a totals error
 * nulls it alone.
 */
export const PROCUREMENT_CONTRACT_AWARD_TOTALS_QUERY = /* GraphQL */ `
  query ProcurementContractAwardTotals($requests: [ProcurementTotalRequestInput!]!) {
    totals: procurementTotals(requests: $requests) {
      id
      totals { valueKind sumLei recordCount }
      included { valueKinds { key labelRo labelEn } }
      explanation { textRo textEn }
    }
  }
`

export const contractAwardTotalsResponseSchema = z.object({
  totals: z
    .array(
      z.object({
        id: z.string(),
        totals: z.array(z.object({ valueKind: z.string(), sumLei: z.string(), recordCount: z.string() })),
        included: z.object({ valueKinds: z.array(z.object({ key: z.string(), labelRo: z.string(), labelEn: z.string() })) }),
        explanation: z.object({ textRo: z.string(), textEn: z.string() }),
      }),
    )
    .nullable(),
})

export type RawContractAwardTotal = NonNullable<z.infer<typeof contractAwardTotalsResponseSchema>['totals']>[number]
