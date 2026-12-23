import { t } from '@lingui/core/macro'
import { rateAllowed, sourceOf, type AnalysisSource, type Question } from './analysis-model'
import { COUNTY_POPULATION } from './county-population'
import { JUSTICE_ARCHIVE_DATE, JUSTICE_FIRST_WHOLE_YEAR } from './hub-years'
import { dayText } from './judicial-format'
import { incompleteYear } from './portal-move'

/** The analysis page's caveats, behind the head's one marker (design.md §15–16). */

/** The day the ÎCCJ's archive stops, when a question reads it alone. The portal's cases have no one day: each court's stop when it moves (`portal-move.ts`). */
export function archiveText(source: AnalysisSource): string | null {
  return source === 'iccj' ? t`Date până la ${dayText(JUSTICE_ARCHIVE_DATE)}` : null
}

/** What the reader should know before the numbers: the warnings the question itself raises (a part-year, a rate, the ÎCCJ's archive), then what holds for every answer. */
export function analysisNotes(question: Question): { readonly warnings: readonly string[]; readonly notes: readonly string[] } {
  const source = sourceOf(question)
  const warnings: string[] = []
  if (incompleteYear(question.year))
    warnings.push(
      source === 'iccj'
        ? t`${question.year} e incomplet: arhiva se oprește la ${dayText(JUSTICE_ARCHIVE_DATE)}.`
        : t`${question.year} e incomplet: din noiembrie 2026, instanțele trec pe rând la un portal nou, pe care nu îl citim încă, iar dosarele lor noi lipsesc de aici. Nu se compară cu alți ani, iar instanțele rămase pe portalul vechi par mai încărcate decât celelalte.`,
    )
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
