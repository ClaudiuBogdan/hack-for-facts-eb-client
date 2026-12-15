import { i18n, type MessageDescriptor } from '@lingui/core'
import { msg } from '@lingui/core/macro'
import type { BillCurrentLocation, BillType, ParliamentBillInitiator } from '@/schemas/parliament'

/**
 * Display labels for a bill's type and current stage. Their own module, apart
 * from `bill-profile-data.ts`, which carries the mock bill fixtures: a card that
 * prints a label must not bring the fixtures with it.
 */

export function getBillTypeLabel(billType: BillType): string {
  switch (billType) {
    case 'guvern':
      return i18n._(msg`Proiect al Guvernului`)
    case 'parlamentar':
      return i18n._(msg`Inițiativă parlamentară`)
    case 'cetateni':
      return i18n._(msg`Inițiativă a cetățenilor`)
    case 'ordonanta':
      return i18n._(msg`Ordonanță de urgență`)
  }
}

export function getBillLocationLabel(location: BillCurrentLocation): string {
  switch (location) {
    case 'camera':
      return i18n._(msg`Camera Deputaților`)
    case 'senat':
      return i18n._(msg`Senat`)
    case 'mediere':
      return i18n._(msg`Comisie de mediere`)
    case 'presedinte':
      return i18n._(msg`La Președinte`)
    case 'promulgat':
      return i18n._(msg`Promulgat`)
    case 'respins':
      return i18n._(msg`Respins`)
    case 'retras':
      return i18n._(msg`Retras`)
    case 'clasat':
      return i18n._(msg`Clasat`)
  }
}

/**
 * The words the mapper writes into `currentStageLabel` when the source printed no status string. The Romanian is
 * the mapper's, word for word; the search-engine head keeps reading the mapper's copy.
 */
const STAGE_FALLBACK_LABELS: Readonly<Record<BillCurrentLocation, MessageDescriptor>> = {
  camera: msg`La Camera Deputaților`,
  senat: msg`La Senat`,
  mediere: msg`Comisie de mediere`,
  presedinte: msg`La promulgare`,
  promulgat: msg`Promulgat`,
  respins: msg`Respins`,
  retras: msg`Retras`,
  clasat: msg`Clasat`,
}

/** A bill's current stage: the source's status string as printed, or, where it printed none, the location in the page's language. */
export function getBillCurrentStageLabel(bill: {
  readonly currentStageLabel: string
  readonly currentStageLabelIsFallback?: boolean
  readonly currentLocation: BillCurrentLocation
}): string {
  return bill.currentStageLabelIsFallback ? i18n._(STAGE_FALLBACK_LABELS[bill.currentLocation]) : bill.currentStageLabel
}

/**
 * The initiator card's name for a Government bill or a citizens' initiative. The mapper writes the Romanian into
 * `departmentName`; the card says it in the page's language. Any other name is printed as it came.
 */
export function getBillInitiatorDepartmentLabel(initiator: ParliamentBillInitiator): string | undefined {
  if (!initiator.departmentName) return undefined
  if (initiator.type === 'guvern') return i18n._(msg`Guvernul României`)
  if (initiator.type === 'cetateni') return i18n._(msg`Inițiativă legislativă a cetățenilor`)
  return initiator.departmentName
}

/**
 * What a final vote decided, said for the NEGATIVE readings only (see `getFinalBillVoteVerdict`): the vote-role chip
 * and the outcome summary print the same words.
 */
export function getBillVoteVerdictLabel(verdict: 'respins' | 'rejection_failed'): string {
  return verdict === 'respins' ? i18n._(msg`Respins`) : i18n._(msg`Respingerea nu a trecut`)
}
