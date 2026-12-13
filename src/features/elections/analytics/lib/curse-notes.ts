import { t } from '@lingui/core/macro'
import type { ElectionsCurseYear } from '@/schemas/elections-search'
import { isRankedYear } from './races'

/** The year as a reader names it: 2004's two rounds apart. */
export const curseYearLabel = (year: ElectionsCurseYear): string => (year === '2004a' ? t`2004 · t1` : year === '2004b' ? t`2004 · t2` : String(year))

/** Why a year without a ranking draws nothing (owner, 1 December 2026; root: never infer a winner). */
export const unrankedText = (year: ElectionsCurseYear): string => {
  if (year === 2020) return t`Cursele din 2020 nu sunt încă afișate aici.`
  const shown = curseYearLabel(year)
  return t`Sursa nu clasifică încă toate cursele din ${shown}, așa că nu arătăm primul, diferența și numărul de candidați din niciuna.`
}

export function raceDayNote(year: ElectionsCurseYear): string | null {
  switch (year) {
    case '2004a': return t`Sunt incluse cursele din 6 iunie. La 13 iunie 2004 s-au repetat 2 scrutine, care nu sunt incluse.`
    case '2004b': return t`Sunt incluse cursele din 20 iunie. La 27 iunie 2004 au avut loc alte 4 scrutine de turul al doilea, care nu sunt incluse.`
    case 2012: return t`Sunt incluse cursele din 10 iunie. La 24 iunie 2012 au avut loc 5 repetări și turul al doilea la Mireșu Mare. Aceste 6 scrutine nu sunt incluse.`
    case 2020: return t`Sunt incluse numai cursele din 27 septembrie 2020.`
    case 2024: return t`Doar ziua de vot din 9 iunie 2024: cele 2 curse pentru primărie din 23 iunie și cea din 7 iulie nu sunt cuprinse.`
    case 2016: return null
  }
}

export function curseNotes(year: ElectionsCurseYear = 2024): { readonly alerts: readonly string[]; readonly facts: readonly string[] } {
  const dayNote = raceDayNote(year)
  if (!isRankedYear(year) && year !== 2020) return { alerts: [unrankedText(year)], facts: [] }
  return {
    alerts: [year === 2024 ? t`Cifrele sunt finale, dar încă neverificate de platformă; cel mai votat nu e numit „ales".` : t`Cel mai votat nu e numit „ales": cursa e numărătoarea, nu rezultatul validat.`],
    facts: [
      ...(dayNote ? [dayNote] : []),
      ...(year === '2004b' ? [t`Turul al doilea din 2004: doar localitățile cu tur al doilea, nu toate primăriile.`] : []),
      ...(year === '2004a' ? [t`Turul întâi din 2004: unde niciun candidat n-a trecut pragul, primarul s-a ales în turul al doilea.`] : []),
      ...(year !== 2024 ? [t`Înainte de 2024 listele nu au o cheie de partid în date: le legăm de partid după numele de pe buletin.`] : []),
      t`Diferența: punctele dintre primii doi, din aceleași voturi valabile, cum le calculează API-ul.`,
      t`Independenții și partidele din afara liniilor numite apar cu numele de pe buletin.`,
      t`Felul localității: din nomenclatorul INS de azi, nu din sursa electorală.`,
    ],
  }
}
