import { plural } from '@lingui/core/macro'
import { fmt } from './analytics-format'

/**
 * The sentences that count acts left off a chart or a list. Each is a whole plural, so its verb agrees with one act
 * as with many („1 act … nu e pe grafic", „20 de acte … nu sunt pe grafic") and each language says it its own way.
 * The number is written by `fmt`, as every other figure on the page.
 */

/** Acts without a year, left off a chart of years. */
export function actsWithoutYearOffChart(n: number): string {
  const count = fmt(n)
  return plural(n, {
    one: `${count} act fără număr sau an nu e pe grafic.`,
    few: `${count} acte fără număr sau an nu sunt pe grafic.`,
    other: `${count} de acte fără număr sau an nu sunt pe grafic.`,
  })
}

/** Acts of the years before the chart's first year. */
export function actsBeforeOffChart(n: number, firstYear: number): string {
  const count = fmt(n)
  const start = String(firstYear)
  return plural(n, {
    one: `${count} act dinainte de ${start} nu e pe grafic.`,
    few: `${count} acte dinainte de ${start} nu sunt pe grafic.`,
    other: `${count} de acte dinainte de ${start} nu sunt pe grafic.`,
  })
}

/** Acts of a stray year after the chart's last year (past the years the API answers). */
export function actsAfterOffChart(n: number, lastYear: number): string {
  const count = fmt(n)
  const end = String(lastYear)
  return plural(n, {
    one: `${count} act datat după ${end} nu e pe grafic.`,
    few: `${count} acte datate după ${end} nu sunt pe grafic.`,
    other: `${count} de acte datate după ${end} nu sunt pe grafic.`,
  })
}

/** Acts of the years a chart in time does not draw. */
export function actsOfOtherYearsOffChart(n: number): string {
  const count = fmt(n)
  return plural(n, {
    one: `${count} act din alți ani nu e pe grafic.`,
    few: `${count} acte din alți ani nu sunt pe grafic.`,
    other: `${count} de acte din alți ani nu sunt pe grafic.`,
  })
}

/** Acts of the selection the acts list may not show (restricted after the layer was computed). */
export function actsHidden(n: number): string {
  const count = fmt(n)
  return plural(n, {
    one: `${count} act al selecției nu poate fi afișat (restricționat după calcul).`,
    few: `${count} acte ale selecției nu pot fi afișate (restricționate după calcul).`,
    other: `${count} de acte ale selecției nu pot fi afișate (restricționate după calcul).`,
  })
}
