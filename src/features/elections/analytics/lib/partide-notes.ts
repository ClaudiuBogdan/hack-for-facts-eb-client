import { t } from '@lingui/core/macro'
import { countyNameRo } from '@/lib/territory-counties'
import { lineLabel } from './lines'
import { PARTY_BALLOTS, type PartyResults } from './parties'

/**
 * What a reader should know before the Partide view's numbers: alerts in amber, read from the figures; then the
 * platform's choices, the line groupings first (owner, 28 November 2026: the notes say each grouping).
 */
export function partideNotes(data: PartyResults | undefined): { readonly alerts: readonly string[]; readonly facts: readonly string[] } {
  const alerts: string[] = []
  if (data) {
    const ballots = PARTY_BALLOTS.map((key) => data[key])
    if (ballots.some((ballot) => ballot && !ballot.verified)) alerts.push(t`Nu toate cifrele sunt încă verificate de platformă.`)
    const differs = [...new Set([...(data.c2020?.differs ?? []), ...(data.s2020?.differs ?? [])])]
    if (differs.length) alerts.push(t`Parlamentare 2020: voturile pentru ${differs.map(lineLabel).join(', ')} sunt marcate în sursă ca diferite de totalul oficial.`)
    if (ballots.some((ballot) => ballot?.votes.some((row) => row.suspect) || ballot?.seats?.some((row) => row.suspect))) alerts.push(t`Unele cifre au un defect cunoscut; sunt marcate acolo unde apar.`)
    if (data.lc2024?.nationalCouncilReportOmission) alerts.push(t`Raportul național omite trei mandate de consilier local. Cifrele naționale includ aceste mandate pe baza procesului-verbal al Sectorului 3.`)
    const votes = partyScope(data.lc2024?.missingVotes)
    const seats = partyScope(data.lc2024?.missingSeats)
    if (votes) alerts.push(t`Consilii locale 2024 · voturi: ${votes}.`)
    if (seats) alerts.push(t`Consilii locale 2024 · mandate: ${seats}.`)
  }
  return {
    alerts,
    facts: [
      t`Liniile sunt gruparea Transparenta.eu: USR cuprinde lista Alianța USR PLUS (2020), iar AUR lista Alianța AUR (europarlamentare 2024).`,
      t`Alianța PSD + PNL și Alianța Dreapta Unită USR - PMP - Forța Dreptei sunt linii proprii; listele Dreapta Unită cu mai puține partide sunt „Alte partide".`,
      t`SOS România și POT au linii proprii; în 2020 nu apar în date, deci nu au o schimbare de arătat.`,
      t`Procentele sunt din voturile valabile ale fiecărei alegeri. Camera și Senatul nu se adună.`,
      ...(data?.eu2024?.seats === null ? [t`Europarlamentare 2024: doar voturi; mandatele nu sunt încă în date.`] : []),
      t`La Cameră, „Alte partide" cuprinde mandatele minorităților naționale.`,
    ],
  }
}

export function partyScope(missing: readonly string[] | undefined): string | undefined {
  return missing?.length ? t`fără ${missing.map((code) => countyNameRo(code) ?? code).join(', ')}` : undefined
}
