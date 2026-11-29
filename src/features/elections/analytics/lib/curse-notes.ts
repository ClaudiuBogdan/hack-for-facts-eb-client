import { t } from '@lingui/core/macro'

/**
 * What a reader should know before the Curse view's numbers: alerts in amber, the platform's choices after them.
 * Checked against the API on 2026-11-28: all 3,185 races of 9 June are served `final` and `UNCHECKED`; the event's
 * other ballot days hold 2 mayor contests (23 June) and 1 (7 July).
 */
export function curseNotes(): { readonly alerts: readonly string[]; readonly facts: readonly string[] } {
  return {
    alerts: [t`Cifrele sunt finale, dar încă neverificate de platformă; cel mai votat nu e numit „ales".`],
    facts: [
      t`Doar ziua de vot din 9 iunie 2024: cele 2 curse pentru primărie din 23 iunie și cea din 7 iulie nu sunt cuprinse.`,
      t`Diferența: punctele dintre primii doi, din aceleași voturi valabile, cum le calculează API-ul.`,
      t`Un independent apare ca „independent", fără nume; un partid din afara liniilor numite, cu numele de pe buletin.`,
      t`Felul localității: din nomenclatorul INS de azi, nu din sursa electorală.`,
    ],
  }
}
