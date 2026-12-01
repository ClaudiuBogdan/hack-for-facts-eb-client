import { t } from '@lingui/core/macro'
import type { ElectionsCurseYear } from '@/schemas/elections-search'
import { isRankedYear } from './races'

/** The year as a reader names it: 2004's two rounds apart. */
export const curseYearLabel = (year: ElectionsCurseYear): string => (year === '2004a' ? t`2004 · t1` : year === '2004b' ? t`2004 · t2` : String(year))

/** Why a year without a ranking draws nothing (owner, 1 December 2026; root: never infer a winner). */
export const unrankedText = (year: ElectionsCurseYear): string => {
  const shown = curseYearLabel(year)
  return t`Sursa nu clasifică încă toate cursele din ${shown}, așa că nu arătăm primul, diferența și numărul de candidați din niciuna (cerere către server S11).`
}

/**
 * What a reader should know before the Curse view's numbers, for the year shown: alerts in amber, the platform's
 * choices after them. Checked against the API on 2026-11-28 (2024: all 3,185 races of 9 June `final` and
 * `UNCHECKED`; the event's other ballot days hold 2 mayor contests on 23 June and 1 on 7 July) and 2026-11-30 (the
 * older years: ranked in 2004 and 2012, not in 2016 and 2020).
 */
export function curseNotes(year: ElectionsCurseYear = 2024): { readonly alerts: readonly string[]; readonly facts: readonly string[] } {
  if (!isRankedYear(year)) return { alerts: [unrankedText(year)], facts: [] }
  return {
    alerts: [year === 2024 ? t`Cifrele sunt finale, dar încă neverificate de platformă; cel mai votat nu e numit „ales".` : t`Cel mai votat nu e numit „ales": cursa e numărătoarea, nu rezultatul validat.`],
    facts: [
      ...(year === 2024 ? [t`Doar ziua de vot din 9 iunie 2024: cele 2 curse pentru primărie din 23 iunie și cea din 7 iulie nu sunt cuprinse.`] : []),
      ...(year === '2004b' ? [t`Turul al doilea din 2004: doar localitățile cu tur al doilea, nu toate primăriile.`] : []),
      ...(year === '2004a' ? [t`Turul întâi din 2004: unde niciun candidat n-a trecut pragul, primarul s-a ales în turul al doilea.`] : []),
      ...(year !== 2024 ? [t`Înainte de 2024 listele nu au o cheie de partid în date: le legăm de partid după numele de pe buletin.`] : []),
      t`Diferența: punctele dintre primii doi, din aceleași voturi valabile, cum le calculează API-ul.`,
      t`Un independent apare ca „independent", fără nume; un partid din afara liniilor numite, cu numele de pe buletin.`,
      t`Felul localității: din nomenclatorul INS de azi, nu din sursa electorală.`,
    ],
  }
}
