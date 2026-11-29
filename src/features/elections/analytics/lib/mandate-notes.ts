import { t } from '@lingui/core/macro'
import { countyNameRo } from '@/lib/territory-counties'
import type { LocalMandates } from './mandates'

/** What a reader should know before the Mandate view's numbers: alerts in amber, the platform's choices after them. */
export function mandateNotes(data: LocalMandates | undefined, county?: string): { readonly alerts: readonly string[]; readonly facts: readonly string[] } {
  const alerts: string[] = []
  if (!county && data?.nationalCouncilReportOmission) alerts.push(t`Raportul național omite trei mandate de consilier local. Totalul afișat le include pe baza procesului-verbal al Sectorului 3.`)
  if (data?.missing.length) alerts.push(t`Fără ${data.missing.map((code) => countyNameRo(code) ?? code).join(', ')}: nu e încă în date, iar totalurile pe țară nu îl cuprind.`)
  if (data?.includesAnnulledMayorContest && (!county || county === 'CT')) {
    alerts.push(t`Centralizarea mandatelor de primar din 9 iunie include scrutinul anulat din Costinești.`)
  } else {
    const selected = data?.counties.find((row) => row.code === county)
    const suspect = county ? selected?.mayors?.some((row) => row.suspect) || selected?.councillors?.some((row) => row.suspect) : data?.suspect
    if (suspect) alerts.push(t`Cifrele cu probleme cunoscute sunt marcate acolo unde apar.`)
  }
  return {
    alerts,
    facts: [
      t`Consiliile județene au două repartizări de mandate, arătate separat: nu se adună.`,
      t`Independenții sunt o singură linie, fără nume; numele de pe buletin rămân pe pagina fiecărei curse.`,
      // Owner, 2026-11-28: only the full alliance's list is ADU; its partial lists stay with the other alliances.
      t`Alianța Dreapta Unită USR - PMP - Forța Dreptei și Alianța PSD + PNL sunt linii proprii; celelalte alianțe (și listele Dreapta Unită cu mai puține partide) și partidele mici sunt „Alte partide".`,
    ],
  }
}
