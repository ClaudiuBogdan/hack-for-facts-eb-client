import { t } from '@lingui/core/macro'

/** What a reader should know before the Curse view's numbers: alerts in amber, the platform's choices after them. */
export function curseNotes(): { readonly alerts: readonly string[]; readonly facts: readonly string[] } {
  return {
    alerts: [t`Voturile numărate pe secții, nu rezultatul final validat: cel mai votat nu e numit „ales".`],
    facts: [
      t`Doar ziua de vot din 9 iunie 2024; votul repetat din câteva localități nu e cuprins.`,
      t`Diferența: punctele dintre primii doi, din aceleași voturi valabile, cum le calculează API-ul.`,
      t`Un independent apare ca „independent", fără nume; un partid din afara liniilor numite, cu numele de pe buletin.`,
      t`Felul localității: din nomenclatorul INS de azi, nu din sursa electorală.`,
    ],
  }
}
