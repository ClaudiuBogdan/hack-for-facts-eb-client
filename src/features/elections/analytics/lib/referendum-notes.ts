import { t } from '@lingui/core/macro'
import type { ReferendumCounty, ReferendumDay } from './referendums'

/**
 * What a reader should know before the Referendumuri view's figures: alerts read from the figures drawn, then the
 * platform's choices (owner, 1 December 2026).
 */
export function referendumNotes(days: readonly ReferendumDay[] | undefined, counties: readonly ReferendumCounty[] | undefined): { readonly alerts: readonly string[]; readonly facts: readonly string[] } {
  const alerts: string[] = []
  const unchecked = (days ?? []).flatMap((day) => day.questions).filter((question) => !question.verified).length
  if (unchecked) alerts.push(t`Cifrele a ${unchecked} întrebări nu sunt încă toate verificate de platformă.`)
  if (counties) {
    const missing = 42 - counties.length
    if (missing > 0) alerts.push(t`${missing} județe nu sunt în datele referendumului ales; pe hartă sunt punctate.`)
    const countyUnchecked = counties.filter((county) => !county.verified).length
    if (countyUnchecked) alerts.push(t`Cifrele din ${countyUnchecked} județe nu sunt încă toate verificate de platformă.`)
  }
  return {
    alerts,
    facts: [
      t`Validitatea fiecărui referendum e cea publicată, nu una calculată din cifre: un referendum fără cvorum își păstrează cifrele, marcate „nevalid”.`,
      t`Nicio rată de prezență în toată țara: înscrișii pe liste sunt cei din țară, iar cei care au votat includ și voturile din străinătate.`,
      t`Pe județe, rata apare doar unde o dă API-ul (2003, 2007, 2012, 2018); la 2009 și 2019, tabelul arată cifrele.`,
      t`Referendumul din 1991 e doar în cifrele din toată țara. Referendumurile locale (București 2024, Sânger 2026) nu sunt în această vedere.`,
    ],
  }
}
