import { t } from '@lingui/core/macro'
import { dayLabel, type CountyPlaces, type CountyTurnout, type TurnoutDay } from './turnout'

/**
 * What a reader should know before the Prezență view's numbers: alerts in amber, read from the figures; then the
 * platform's choices (owner, 29 November 2026: a rate only where the API serves one, otherwise the counts with what
 * each takes in; abroad never a rate). What a count takes in sits beside it, numbered, not here.
 */
export function prezentaNotes(
  days: readonly TurnoutDay[] | undefined,
  counties?: CountyTurnout,
  places?: CountyPlaces,
): { readonly alerts: readonly string[]; readonly facts: readonly string[] } {
  const alerts: string[] = []
  if (days) {
    const unchecked = days.filter((day) => day.unchecked)
    if (unchecked.length) alerts.push(t`Neverificate încă de platformă, pe țară: ${unchecked.map((day) => dayLabel(day.key)).join(', ')}.`)
    const abroad = days.filter((day) => day.abroadUnchecked && day.abroad !== null)
    if (abroad.length) alerts.push(t`Voturile din străinătate neverificate încă de platformă: ${abroad.map((day) => dayLabel(day.key)).join(', ')}.`)
  }
  if (counties?.unchecked.length) alerts.push(t`Neverificate încă de platformă, pe județe: ${counties.unchecked.map(dayLabel).join(', ')}.`)
  if (places?.unchecked) alerts.push(t`Cifrele localităților de la Cameră nu sunt încă toate verificate de platformă.`)
  if (days) {
    const differs = days.filter((day) => day.issues.includes('OFFICIAL_TOTAL_DIFFERS'))
    if (differs.length) alerts.push(t`Marcate în sursă ca diferite de totalul oficial: ${differs.map((day) => dayLabel(day.key)).join(', ')}.`)
  }
  return {
    alerts,
    facts: [
      t`Rata: doar cea dată de API. Unde lipsește, arătăm cei care au votat și înscrișii pe liste, cu ce cuprinde fiecare, după sursă.`,
      t`Străinătatea: voturile și partea lor din toate voturile, niciodată o rată.`,
      t`Locale 2024: alegerea consiliilor locale, ziua de 9 iunie; turul al doilea și votul reluat nu au cifre pe țară.`,
      t`Pe județe: o hartă la zilele cu rate pe județe în date (europarlamentarele din 2007, prezidențialele din 2014), un tabel cu cifrele la celelalte; parlamentarele sunt doar în circumscripțiile lor.`,
      t`Localitățile: la Cameră, 2020 și 2024, fiecare cu cifrele ei; pașii și clasamentele, doar din ratele date de API.`,
      t`Felul localității: din nomenclatorul INS de azi, nu din sursa electorală.`,
    ],
  }
}
