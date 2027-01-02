/**
 * Which of the flows that carried public money to a company are money
 * received.
 *
 * `FLOW_META` is declared `satisfies Record<MoneyFlowType, FlowMeta>`, so a
 * type added to the list fails typecheck here until it says which it is.
 */
export const MONEY_FLOW_TYPES = [
  'direct_acquisition',
  'procurement_contract',
  'pnrr_payment',
  'pnrr_commitment',
  'budget_execution',
] as const

export type MoneyFlowType = (typeof MONEY_FLOW_TYPES)[number]

type FlowMeta = {
  /**
   * False when the amount is an obligation rather than money received. The PNRR
   * spec is explicit that a commitment must never be summed with payments, so
   * these are never shown as receipts.
   */
  readonly isReceipt: boolean
}

const FLOW_META = {
  direct_acquisition: { isReceipt: true },
  procurement_contract: { isReceipt: true },
  pnrr_payment: { isReceipt: true },
  budget_execution: { isReceipt: true },
  /** An obligation entered into, not money paid out. */
  pnrr_commitment: { isReceipt: false },
} satisfies Record<MoneyFlowType, FlowMeta>

function isKnownFlowType(flowType: string): flowType is MoneyFlowType {
  return flowType in FLOW_META
}

export function isReceiptFlow(flowType: string): boolean {
  return isKnownFlowType(flowType) ? FLOW_META[flowType].isReceipt : false
}
