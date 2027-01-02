import { z } from 'zod'

/**
 * Procurement domain UI-boundary schemas.
 *
 * Shapes mirror the procurement GraphQL contract the client is built against
 * (docs/design/procurement/graphql-api-spec.md; prod ground truth in
 * docs/procurement-prod-schema-reference.md). The live adapter
 * (features/procurement/api/procurement-api.live.ts) Zod-parses raw GraphQL
 * responses and maps them onto these types.
 *
 * Conventions:
 * - **Money is flat** on each record: `valueRon` / `estimatedValueRon` /
 *   `awardedValueRon` are the row's OWN parsed RON **decimal strings**
 *   ('1171228.00') or null, and a `value` block carries the data-layer
 *   resolution (rules v2). Display keys on `value.valueRonComparable` +
 *   `value.valueState`, never the raw own value. Parse strings to numbers only
 *   at display time.
 * - Aggregate counts remain **bigint decimal strings** end-to-end. Unknown and
 *   abstained answers remain null; they are never converted to zero.
 * - Every analysis block carries the server's answerability envelope. Metadata
 *   applies only to the block it accompanies.
 */

// ---------------------------------------------------------------------------
// Identity, money, source vocabulary
// ---------------------------------------------------------------------------

/**
 * Reusable string-shape schemas mirroring the DTO's decimal/bigint string
 * fields, so malformed live data fails at the Zod boundary instead of becoming
 * NaN / 0 downstream. RON amounts allow a leading sign (modification deltas can
 * be negative); counts are non-negative integers; rates are 0..1.
 */
export const decimalStringSchema = z
  .string()
  .regex(/^-?\d+(\.\d+)?$/, 'expected a decimal string')
export const bigintStringSchema = z
  .string()
  .regex(/^\d+$/, 'expected a non-negative integer string')

export const partySchema = z.object({
  cui: z.string().nullable(),
  name: z.string().nullable(),
  displayName: z.string().nullable(),
  /**
   * `authority | company | natural_person` where the API classifies the party
   * (direct acquisitions, D6); null or absent elsewhere. A `natural_person`
   * has no CUI and no name, and is never named.
   */
  displayKind: z.string().nullable().optional(),
  /**
   * A direct-purchase supplier on a ranking row: whether it may link to its
   * supplier page — a company the API names only (PROC-KR9T). Absent
   * elsewhere.
   */
  linked: z.boolean().optional(),
})

export type Party = z.infer<typeof partySchema>

/**
 * The data-layer value resolution (rules v2), mirroring the server
 * `ProcurementValueResolution`. `valueRonComparable` is the ONLY
 * cross-row-comparable money; `valueState` explains its presence/absence and
 * `valueAccepted` is true iff the state is accepted (the money is servable).
 * `valueComparableBasis` is 'official' (a source RON amount) or 'derived_bnr'
 * (a BNR-converted foreign amount).
 */
export const valueResolutionSchema = z.object({
  valueState: z.string().nullable(),
  valueStateRule: z.string().nullable(),
  valueAccepted: z.boolean(),
  valueRonComparable: decimalStringSchema.nullable(),
  valueComparableBasis: z.string().nullable(),
  valueRulesVersion: z.number().nullable(),
  valueResolvedAt: z.string().nullable(),
})

/**
 * Flat money slice for display. `valueRon` is the row's OWN parsed RON evidence
 * (a decimal string, or null); `value` is the data-layer resolution — null for
 * unresolved slices (an estimated value, a modification delta, a lot winner).
 * Display keys on `value.valueRonComparable` + `value.valueState`, NEVER the raw
 * own `valueRon` (which is a garbage number for `invalid_source_value` rows).
 */
export const moneyFieldsSchema = z.object({
  valueRon: decimalStringSchema.nullable(),
  currency: z.string().nullable(),
  value: valueResolutionSchema.nullable(),
})

export type MoneyFields = z.infer<typeof moneyFieldsSchema>

/** Prod source-system vocabulary (per record). */
export const procurementSourceSystemSchema = z.enum([
  'seap_notice',
  'seap_contracts',
  'seap_da',
  'seap_dan',
  'elicitatie',
  'elicitatie_da',
  'elicitatie_ca_award',
])

export type ProcurementSourceSystem = z.infer<
  typeof procurementSourceSystemSchema
>

/**
 * Grain used by the unified procurement analysis API. framework / calloff /
 * modification (value-basis wave) are EXPLICIT-ONLY populations — they answer
 * only when named; implicit requests fan out over the three core grains.
 */
export const procurementAnalysisGrainSchema = z.enum([
  'procedure',
  'contract',
  'direct_acquisition',
  'framework',
  'calloff',
  'modification',
])

export type ProcurementAnalysisGrain = z.infer<
  typeof procurementAnalysisGrainSchema
>

export const procurementStatusSchema = z.enum([
  'published',
  'in_evaluation',
  'awarded',
  'in_progress',
  'closed',
  'cancelled',
  'suspended',
  'finalized',
  'offered',
  'unknown',
])

export type ProcurementStatus = z.infer<typeof procurementStatusSchema>

// ---------------------------------------------------------------------------
// Grain records (flat money + flat provenance)
// ---------------------------------------------------------------------------

export const directAcquisitionRecordSchema = moneyFieldsSchema.extend({
  id: z.string(),
  grain: z.literal('direct_acquisition'),
  uniqueCode: z.string().nullable(),
  title: z.string().nullable(),
  /** `privacy` when the title is withheld until its review; `cpvLabel` then names the purchase. */
  titleWithheld: z.string().nullable().optional(),
  cpvLabel: z.string().nullable().optional(),
  authority: partySchema,
  supplier: partySchema,
  cpvCode: z.string().nullable(),
  cpvDivisionCode: z.string().nullable(),
  estimatedValueRon: decimalStringSchema.nullable(),
  status: procurementStatusSchema,
  stateId: z.string().nullable(),
  countyName: z.string().nullable(),
  publicationDate: z.string().nullable(),
  finalizationDate: z.string().nullable(),
  sourceSystem: procurementSourceSystemSchema,
  sourceUrl: z.string().nullable(),
  isCanonical: z.boolean(),
  dupGroupId: z.string().nullable(),
})

export type DirectAcquisitionRecord = z.infer<
  typeof directAcquisitionRecordSchema
>

/** UI search-grain selector (which record type to list). */
export const procurementGrainSchema = z.enum([
  'procedures',
  'contracts',
  'direct_acquisitions',
  'modifications',
])

export type ProcurementGrain = z.infer<typeof procurementGrainSchema>

// ---------------------------------------------------------------------------
// Unified analysis answerability
// ---------------------------------------------------------------------------

export const procurementAnswerabilitySchema = z.enum([
  'served',
  'degraded',
  'abstained',
])

export const procurementAnswerReasonSchema = z.enum([
  'SPEND_COVERAGE_BELOW_GATE',
  'SPEND_SERVED_DISCLOSED',
  'TIME_COVERAGE_BELOW_FLOOR',
  'GEO_COVERAGE_BELOW_FLOOR',
  'MISSING_QUALITY_VERDICT',
  'TIME_COVERAGE_DEGRADED',
  'GEO_COVERAGE_DEGRADED',
  'GENERATION_LACKS_CAPABILITY',
])

export const procurementAnswerMetaSchema = z.object({
  answerability: procurementAnswerabilitySchema,
  reason: procurementAnswerReasonSchema.nullable(),
  policyKey: z.string(),
  grain: procurementAnalysisGrainSchema,
  valueBasis: z.string().nullable(),
  dateBasis: z.string(),
  population: z.string(),
  buildId: z.string(),
  counts: z
    .object({ rows: bigintStringSchema, withValue: bigintStringSchema })
    .nullable(),
  undatedInScope: z
    .object({
      count: bigintStringSchema,
      valueRon: decimalStringSchema.nullable(),
    })
    .nullable(),
  provisional: z.boolean(),
  caveats: z.array(z.string()),
  canonicalScope: z.string(),
})

export type ProcurementAnswerMeta = z.infer<
  typeof procurementAnswerMetaSchema
>

// ---------------------------------------------------------------------------
// Aggregate rollup rows (counts are bigint decimal strings)
// ---------------------------------------------------------------------------

/** A ranked org-edge row (top authorities / top suppliers). */
export const topPartyRowSchema = z.object({
  authority: partySchema.nullable(),
  supplier: partySchema.nullable(),
  grain: procurementAnalysisGrainSchema,
  /**
   * D6, direct purchases: `natural_person` is the one group of suppliers the
   * platform does not name; `unnamed_supplier` one supplier the API did not
   * serve as a company. Contract awards (owner, 28 November 2026):
   * `withheld_suppliers` groups every supplier the API does not name,
   * `joint_awards` every award won jointly, not attributed. None has a party
   * or a link.
   */
  bucketKind: z.enum(['top', 'other', 'unknown', 'natural_person', 'unnamed_supplier', 'withheld_suppliers', 'joint_awards']),
  flowCount: bigintStringSchema,
  amountRonSum: decimalStringSchema.nullable(),
  amountPresentCount: bigintStringSchema,
  amountMissingCount: bigintStringSchema,
  firstFlowDate: z.string().nullable(),
  lastFlowDate: z.string().nullable(),
  evidenceRefsSample: z.array(z.string()),
  shareOfScope: decimalStringSchema.nullable(),
})

export type TopPartyRow = z.infer<typeof topPartyRowSchema>

/** A CPV-division breakdown row. */
export const categoryRowSchema = z.object({
  cpvDivisionCode: z.string().nullable(),
  cpvDivisionLabelEn: z.string().nullable(),
  cpvDivisionLabelRo: z.string().nullable(),
  grain: procurementAnalysisGrainSchema,
  bucketKind: z.enum(['top', 'other', 'unknown']),
  flowCount: bigintStringSchema,
  amountRonSum: decimalStringSchema.nullable(),
  amountPresentCount: bigintStringSchema,
  amountMissingCount: bigintStringSchema,
  shareOfScope: decimalStringSchema.nullable(),
})

export type CategoryRow = z.infer<typeof categoryRowSchema>

/**
 * Per-measure money answerability: one stats block can carry different
 * verdicts per money basis (awarded disclosed + estimated abstained). Display
 * of a NON-anchor money figure must key on ITS verdict, not the block meta.
 */
export const procurementMoneyVerdictSchema = z.object({
  measure: z.string(),
  answerability: procurementAnswerabilitySchema,
  reason: procurementAnswerReasonSchema.nullable(),
  caveats: z.array(z.string()),
})

export type ProcurementMoneyVerdict = z.infer<
  typeof procurementMoneyVerdictSchema
>

export const procurementStatsBlockSchema = z.object({
  grain: procurementAnalysisGrainSchema,
  recordCount: bigintStringSchema.nullable(),
  withValueCount: bigintStringSchema.nullable(),
  withEstimatedCount: bigintStringSchema.nullable(),
  valueAwardedSum: decimalStringSchema.nullable(),
  valueEstimatedSum: decimalStringSchema.nullable(),
  /** Framework grain only: Σ attributed ceiling (maximum committed, NOT spend). */
  valueCeilingSum: decimalStringSchema.nullable(),
  /** Contract grain only: Σ modification-adjusted value (verified chains). */
  valueModAdjustedSum: decimalStringSchema.nullable(),
  /**
   * Contract grain only: Σ awarded value over the SAME population as
   * `valueModAdjustedSum`. The pair is the only valid amendment delta —
   * `valueModAdjustedSum - valueAwardedSum` compares different populations
   * and reads as a spurious multi-billion "saving".
   */
  valueAwardedMatchedSum: decimalStringSchema.nullable(),
  avgValueAwarded: decimalStringSchema.nullable(),
  minMonth: z.string().nullable(),
  maxMonth: z.string().nullable(),
  moneyVerdicts: z.array(procurementMoneyVerdictSchema),
  meta: procurementAnswerMetaSchema,
})

export const procurementGrainAnalyticsSchema = z.object({
  grain: procurementAnalysisGrainSchema,
  stats: procurementStatsBlockSchema,
  topAuthorities: z.array(topPartyRowSchema),
  topSuppliers: z.array(topPartyRowSchema),
  topCategories: z.array(categoryRowSchema),
  meta: z.object({
    authoritiesRankedBy: z.enum(['count', 'value']).nullable(),
    suppliersRankedBy: z.enum(['count', 'value']).nullable(),
    categoriesRankedBy: z.enum(['count', 'value']).nullable(),
    authorities: procurementAnswerMetaSchema.nullable(),
    suppliers: procurementAnswerMetaSchema.nullable(),
    categories: procurementAnswerMetaSchema.nullable(),
  }),
})

export type ProcurementGrainAnalytics = z.infer<
  typeof procurementGrainAnalyticsSchema
>

export const sameDayCandidateSchema = z.object({
  candidateDate: z.string(),
  authority: partySchema,
  supplier: partySchema,
  cpvCode: z.string().nullable(),
  cpvDivisionCode: z.string().nullable(),
  sameDayCount: bigintStringSchema,
  sameDayTotalRon: decimalStringSchema.nullable(),
  maxSingleAmountRon: decimalStringSchema.nullable(),
  amountPresentCount: bigintStringSchema,
  amountMissingCount: bigintStringSchema,
  evidenceRefsSample: z.array(z.string()),
})

export type SameDayCandidate = z.infer<typeof sameDayCandidateSchema>

/** Review-signal kinds backed by prod projections (others are UI-derived only). */
export const reviewSignalKindSchema = z.enum(['same_day', 'repeated_pairs'])

export type ReviewSignalKind = z.infer<typeof reviewSignalKindSchema>

/**
 * Why a direct acquisition has no detail body. Absence of a detail is NOT
 * absence of a purchase — the detail surface covers ~41% of direct acquisitions
 * by design, and the three "missing" cases mean very different things:
 * NOT_AVAILABLE_FOR_SOURCE is permanent (that family has no detail feed at
 * all), NOT_CAPTURED is a gap a running backfill is still closing, and
 * TEMPORARILY_UNAVAILABLE is this request failing to read the detail projection
 * — it says nothing about the source, and the summary shown above stays valid.
 */
export type DaDetailAvailability =
  | 'AVAILABLE'
  | 'NOT_AVAILABLE_FOR_SOURCE'
  | 'NOT_CAPTURED'
  | 'TEMPORARILY_UNAVAILABLE'

/** One catalog line item of a direct acquisition. */
export type DaItem = {
  readonly id: string
  readonly itemIndex: number
  readonly catalogItemCode: string | null
  readonly catalogItemName: string | null
  readonly catalogItemDescription: string | null
  readonly itemMeasureUnit: string | null
  readonly cpvCode: string | null
  readonly cpvText: string | null
  /** Decimal strings — keep them as strings; formatting must not lose precision. */
  readonly itemQuantity: string | null
  readonly unitPrice: string | null
  readonly unitEstimatedPrice: string | null
  readonly catalogUnitPrice: string | null
  readonly lineValue: string | null
  /** The SEAP page, or null for an api-pub read without one (owner, 5 Dec 2026: never an API link). */
  readonly sourceUrl: string | null
}

export type DaDetail = {
  readonly description: string | null
  readonly deliveryCondition: string | null
  readonly paymentCondition: string | null
  readonly contractTypeText: string | null
  readonly isEuFunded: boolean
  readonly euFundText: string | null
  readonly caDecisionDate: string | null
  readonly caDecisionDeadline: string | null
  readonly supplierDecisionDate: string | null
  readonly supplierDecisionDeadline: string | null
  readonly caRejectionReason: string | null
  readonly supplierRejectionReason: string | null
  readonly correctionReason: string | null
  readonly documentCount: number
  readonly itemCount: number
  readonly itemsTotal: string | null
  readonly itemsValueDelta: string | null
  /** false = the source's own numbers disagree; null = nothing to reconcile against. */
  readonly itemsReconciled: boolean | null
  /** true = free text withheld from this caller (contact data), not absent. */
  readonly textRedacted: boolean
  /** The SEAP page, or null for an api-pub read without one (owner, 5 Dec 2026: never an API link). */
  readonly sourceUrl: string | null
  readonly items: readonly DaItem[]
}

// ---------------------------------------------------------------------------
// Generic data-status / provenance (shared layer, defined here so adapters
// can attach the same shape without a UI-only import cycle).
// ---------------------------------------------------------------------------

export const dataStatusSchema = z.enum([
  'live',
  'mock',
  'partial',
  'stale',
  'blocked',
  'unverified',
])

export type DataStatus = z.infer<typeof dataStatusSchema>

export const provenanceInfoSchema = z.object({
  sourceLabel: z.string(),
  sourceUrl: z.string().nullable(),
  scraperRef: z.string().nullable(),
  retrievedAt: z.string().nullable(),
  publishedAt: z.string().nullable(),
  parserNotes: z.array(z.string()),
})

export type ProvenanceInfo = z.infer<typeof provenanceInfoSchema>

export const identityConfidenceSchema = z.enum(['high', 'medium', 'low'])

export type IdentityConfidence = z.infer<typeof identityConfidenceSchema>

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/**
 * Derive a dataset status from one server answer envelope. Metadata never
 * applies beyond the analysis block that supplied it.
 */
export function procurementDataStatus(meta: ProcurementAnswerMeta): DataStatus {
  switch (meta.answerability) {
    case 'served':
      return 'live'
    case 'degraded':
      return 'partial'
    case 'abstained':
      return 'unverified'
  }
}
