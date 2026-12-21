import { t } from '@lingui/core/macro'
import { countyNameRo } from '@/lib/territory-counties'
import { lineLabel, total, voteShareNote, type LineCount } from './lines'
import { PARTY_BALLOTS, type PartyHistory, type PartyResults } from './parties'

/**
 * What a reader should know before the Partide view's numbers: alerts in amber, read from the figures; then the
 * platform's choices, the line groupings first (owner, 28 November 2026: the notes say each grouping).
 */
export function partideNotes(data: PartyResults | undefined, history?: PartyHistory, ranking?: {
  readonly note?: string
  readonly counted?: number
  readonly published?: readonly LineCount[] | null
  /** The counties the published centralisation leaves out; `counted` already leaves them out too. */
  readonly missing?: readonly string[]
  readonly locale: string
}): { readonly alerts: readonly string[]; readonly facts: readonly string[] } {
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
  if (history) {
    const name = (key: string) => (key.startsWith('eu') ? t`Europarlamentare ${key.slice(2)}` : key.startsWith('c') ? t`Camera ${key.slice(1)}` : t`Senatul ${key.slice(1)}`)
    const keys = Object.keys(history) as (keyof PartyHistory)[]
    const roster = keys.filter((key) => history[key]?.incompleteRoster)
    if (roster.length) alerts.push(t`Sursa nu stabilește lista completă a concurenților la: ${roster.map(name).join(', ')}. Voturile sunt cele raportate.`)
    if (keys.some((key) => history[key] && !history[key]?.verified)) alerts.push(t`Nu toate cifrele alegerilor mai vechi sunt încă verificate de platformă.`)
  }
  if (ranking?.counted !== undefined && ranking.published) {
    const published = total(ranking.published)
    const n = new Intl.NumberFormat(ranking.locale).format
    const difference = Math.abs(ranking.counted - published)
    const counted = n(ranking.counted)
    const centralised = n(published)
    const gap = n(difference)
    const without = (ranking.missing ?? []).map((code) => countyNameRo(code) ?? code).join(', ')
    // The published figure is the 9 June centralisation; the count follows each place's decisive ballot.
    if (difference)
      alerts.push(without
        ? t`În 2024, fără ${without}, clasamentul numără ${counted} primării după scrutinul decisiv, cu tot cu alegerile repetate. Centralizarea scrutinului din 9 iunie, la Mandate, dă ${centralised}. Între ele este o diferență de ${gap}.`
        : t`În 2024, clasamentul numără ${counted} primării după scrutinul decisiv, cu tot cu alegerile repetate. Centralizarea scrutinului din 9 iunie, la Mandate, dă ${centralised}. Între ele este o diferență de ${gap}.`)
  }
  return {
    alerts,
    facts: [
      ...(ranking?.note
        ? [
            ranking.note,
            t`Pentru 2020 și 2024 folosim „primul la voturi — ales după regula turului unic (derivat din voturi)”.`,
            t`„—” înseamnă că linia nu a câștigat nicio primărie în acel an. Tabelele nu spun dacă a candidat.`,
          ]
        : []),
      t`Liniile sunt gruparea Transparenta.eu: USR cuprinde lista Alianța USR PLUS (2020) și Alianța 2020 USR PLUS (europarlamentare 2019), iar AUR lista Alianța AUR (europarlamentare 2024).`,
      t`Alegerile 1992–2016: listele nu au o cheie de partid în date, așa că le legăm după numele de pe buletin. O listă cu numele unui partid intră la acel partid; alianțele și partidele redenumite au linii proprii.`,
      t`Alianțe, ca pe buletin: CDR (condusă de PNȚCD), USD (PD și PSDR), Polul PDSR (PDSR, PSDR, PUR), PSD+PUR, DA (PNL și PD), PSD+PC, USL (PSD, PNL, PC, UNPR), ARD (PDL, Forța Civică, PNȚCD), PSD-UNPR-PC.`,
      t`Partide redenumite, fiecare cu linia lui: FDSN, apoi PDSR, apoi PSD; FSN, apoi PD, apoi PDL. O listă sub 3% la toate alegerile e în „Alte partide".`,
      t`Dungile leagă formele aceleiași familii politice de la o alegere la alta, lectura Transparenta.eu: PSD (FDSN, PDSR, Polul PDSR, PSD+PUR, PSD+PC, USL, PSD-UNPR-PC); PNL (CDR în 1996, DA, USL); PD (FSN, USD, DA, PDL, ARD, apoi PNL din 2014); CDR (CDR 2000); PLD (PDL). O alianță continuă fiecare familie din ea.`,
      t`Alianța PSD + PNL și Alianța Dreapta Unită USR - PMP - Forța Dreptei sunt linii proprii; listele Dreapta Unită cu mai puține partide sunt „Alte partide".`,
      t`SOS România și POT au linii proprii; în 2020 nu apar în date, deci nu au o schimbare de arătat.`,
      voteShareNote(),
      t`Dacă lipsește o bază comună pentru ponderile publicate, toate ponderile din comparație se calculează din voturile raportate la fiecare alegere.`,
      t`Camera și Senatul nu se adună.`,
      ...(data?.eu2024?.seats === null ? [t`Europarlamentare 2024: doar voturi; mandatele nu sunt încă în date.`] : []),
      t`La Cameră, „Alte partide" cuprinde mandatele minorităților naționale.`,
    ],
  }
}

export function partyScope(missing: readonly string[] | undefined): string | undefined {
  return missing?.length ? t`fără ${missing.map((code) => countyNameRo(code) ?? code).join(', ')}` : undefined
}
