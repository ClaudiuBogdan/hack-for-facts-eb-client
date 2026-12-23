import { t } from '@lingui/core/macro'
import { rateAllowed, sourceOf, type AnalysisSource, type Question } from './analysis-model'
import { COUNTY_POPULATION } from './county-population'
import { JUSTICE_FIRST_WHOLE_YEAR, JUSTICE_LAST_CAPTURE_YEAR } from './hub-years'
import { dayText, monthText } from './judicial-format'

/** The analysis page's dates and caveats, behind the head's one marker (design.md §15–16). */

/**
 * The newest date each source's cases carry, as the API holds it now: the
 * Portal's last modification and the ÎCCJ archive's last case date. The page's
 * figures are live, so its dates are too, never the front door's snapshot's.
 */
export interface SourceDates {
  readonly portal: string | null
  readonly iccj: string | null
}

const inYear = (date: string | null, year: number): date is string => date !== null && Number(date.slice(0, 4)) === year

/** The newest date a source's cases carry; both sources run to the Portal's. Null while the dates are not read. */
export function asOfOf(source: AnalysisSource, dates: SourceDates | null): string | null {
  return (source === 'iccj' ? dates?.iccj : dates?.portal) ?? null
}

/** The day a question's data runs to: one date, or the Portal's with the ÎCCJ archive's when it reads both. */
function cutoffText(source: AnalysisSource, dates: SourceDates | null): string | null {
  const asOf = asOfOf(source, dates)
  if (asOf === null) return null
  return source === 'both' && dates?.iccj ? t`${dayText(asOf)} (Înalta Curte: ${dayText(dates.iccj)})` : dayText(asOf)
}

/** How recent a question's data is, as the head says it. */
export function freshnessText(source: AnalysisSource, dates: SourceDates | null): string | null {
  const cutoff = cutoffText(source, dates)
  return cutoff === null ? null : t`Date până la ${cutoff}`
}

const monthOf = (asOf: string) => monthText(asOf.slice(0, 7), 'long').split(' ')[0] ?? asOf.slice(0, 7)

/**
 * The month a year's data runs to, as a word („decembrie") — the Portal's with the ÎCCJ archive's when a question reads
 * both („decembrie; ÎCCJ: iulie"). Null for a year the source's newest date is not in: in January the year before is over.
 */
export function partYearText(year: number, source: AnalysisSource, dates: SourceDates | null): string | null {
  const asOf = asOfOf(source, dates)
  if (!inYear(asOf, year)) return null
  return source === 'both' && dates && inYear(dates.iccj, year) ? t`${monthOf(asOf)}; ÎCCJ: ${monthOf(dates.iccj)}` : monthOf(asOf)
}

/** Whether a year is still running in a source: its newest date's year; the capture's last known one while that is not read. */
export function runningYear(year: number, source: AnalysisSource, dates: SourceDates | null): boolean {
  const asOf = asOfOf(source, dates)
  return asOf === null ? year === JUSTICE_LAST_CAPTURE_YEAR : inYear(asOf, year)
}

/** What the reader should know before the numbers: the warnings the question itself raises (a part-year, a rate, the ÎCCJ's archive), then what holds for every answer. */
export function analysisNotes(question: Question, dates: SourceDates | null): { readonly warnings: readonly string[]; readonly notes: readonly string[] } {
  const source = sourceOf(question)
  const warnings: string[] = []
  if (runningYear(question.year, source, dates)) {
    const cutoff = cutoffText(source, dates)
    warnings.push(cutoff === null ? t`${question.year} e un an parțial. Nu se compară cu un an întreg.` : t`${question.year} e un an parțial: datele se opresc la ${cutoff}. Nu se compară cu un an întreg.`)
  }
  if (question.year < JUSTICE_FIRST_WHOLE_YEAR && source !== 'iccj')
    warnings.push(
      t`${question.year} e dinaintea preluării dense, din ${JUSTICE_FIRST_WHOLE_YEAR}: portalul a fost preluat după data modificării dosarelor, așa că anul are doar dosarele modificate mai târziu, o parte necunoscută din volumul lui. Nu se compară cu alți ani.`,
    )
  if (question.masura === 'locuitori' && rateAllowed(question, COUNTY_POPULATION.year))
    warnings.push(
      t`La 1.000 de locuitori: dosarele instanțelor din județ, la locuitorii lui la 1 ianuarie ${COUNTY_POPULATION.year} (INS), calculat de Transparenta.eu. O instanță judecă și pentru alte județe, iar un dosar e judecat unde e competentă instanța, nu unde locuiesc părțile.`,
    )
  if (source === 'iccj') warnings.push(t`Arhiva Înaltei Curți e un set parțial, mai plin în anii recenți: anii ei nu se compară între ei.`)
  return {
    warnings,
    notes: [
      t`Anul unui dosar e anul datei lui din sursă — antetul de pe portal sau data din arhiva ÎCCJ —, nu neapărat data înregistrării.`,
      t`Anii dinainte de ${JUSTICE_FIRST_WHOLE_YEAR} au doar dosarele portalului modificate mai târziu (preluarea a mers după data modificării): o parte necunoscută, nu volumul instanțelor.`,
      t`Un dosar e numărat la fiecare instanță unde e înregistrat: același dosar, ajuns în apel, apare și la instanța de apel, sub același număr.`,
      ...(source === 'both' ? [t`Arhiva Înaltei Curți e parțială și mai plină în anii recenți: nu i se arată o schimbare față de anul trecut, iar în totaluri mărește puțin schimbarea.`] : []),
      // The portal publishes outcomes; the ÎCCJ's archive alone is a separate source, so it makes no such claim.
      source === 'iccj'
        ? t`Soluțiile din ședințe și numele persoanelor nu sunt afișate aici: persoanele sunt doar numărate.`
        : t`Soluțiile din ședințe și numele persoanelor nu sunt afișate aici, deși portalul le publică: persoanele sunt doar numărate.`,
    ],
  }
}
