import { t } from '@lingui/core/macro'
import { dayLabel, type CountyPlaces, type CountyRates, type TurnoutDay } from './turnout'

/**
 * What a reader should know before the Prezență view's numbers: alerts in amber, read from the figures; then the
 * platform's choices (owner, 29 November 2026: no parliamentary rate; abroad never a rate; the Chamber's base).
 */
export function prezentaNotes(
  days: readonly TurnoutDay[] | undefined,
  counties?: CountyRates,
  places?: CountyPlaces,
): { readonly alerts: readonly string[]; readonly facts: readonly string[] } {
  const alerts: string[] = []
  if (days) {
    const unchecked = days.filter((day) => day.unchecked)
    if (unchecked.length) alerts.push(t`Neverificate încă de platformă, pe țară: ${unchecked.map((day) => dayLabel(day.key)).join(', ')}.`)
  }
  if (counties?.unchecked.length) alerts.push(t`Neverificate încă de platformă, pe județe: ${counties.unchecked.map(dayLabel).join(', ')}.`)
  if (places?.unchecked) alerts.push(t`Cifrele localităților de la Cameră nu sunt încă toate verificate de platformă.`)
  if (days) {
    const postal = days.filter((day) => day.issues.includes('POSTAL_VOTED_ENVELOPES'))
    if (postal.length) alerts.push(t`Cei care au votat cuprind și plicurile votului prin corespondență, cum le marchează sursa: ${postal.map((day) => dayLabel(day.key)).join(', ')}.`)
    const differs = days.filter((day) => day.issues.includes('OFFICIAL_TOTAL_DIFFERS'))
    if (differs.length) alerts.push(t`Marcate în sursă ca diferite de totalul oficial: ${differs.map((day) => dayLabel(day.key)).join(', ')}.`)
  }
  return {
    alerts,
    facts: [
      t`Rata: cea dată de API (europarlamentare, locale) sau, la prezidențiale, cei care au votat împărțiți la înscriși, marcată „calculată".`,
      t`Parlamentare: fără rată. Înscrișii de la Cameră sunt o bază mai largă decât la celelalte alegeri (Cluj, 1 decembrie 2024: 652.377, față de 615.924 la turul din 24 noiembrie).`,
      t`Străinătatea: voturile și partea lor din toate voturile, niciodată o rată.`,
      t`Locale 2024: alegerea consiliilor locale, ziua de 9 iunie; turul al doilea și votul reluat nu au cifre pe țară.`,
      t`Pe județe: doar zilele care le dau într-un singur loc; parlamentarele sunt doar în cele 43 de circumscripții.`,
      t`Localitățile: la Cameră, 2020 și 2024, pe baza Camerei; se compară doar între ele, nu cu ratele altor alegeri.`,
      t`Felul localității: din nomenclatorul INS de azi, nu din sursa electorală.`,
    ],
  }
}
