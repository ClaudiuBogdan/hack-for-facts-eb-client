import { i18n } from '@lingui/core'
import { msg } from '@lingui/core/macro'
import type { BillCurrentLocation, BillType } from '@/schemas/parliament'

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
 * What a final vote decided, said for the NEGATIVE readings only (see `getFinalBillVoteVerdict`): the vote-role chip
 * and the outcome summary print the same words.
 */
export function getBillVoteVerdictLabel(verdict: 'respins' | 'rejection_failed'): string {
  return verdict === 'respins' ? i18n._(msg`Respins`) : i18n._(msg`Respingerea nu a trecut`)
}
