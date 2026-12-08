import { t } from '@lingui/core/macro'
import type { ElectionUatTable } from '@/schemas/election-uat-table'
import { mapBallotLabel, mapLinesOf, type MapCounties, type PresidentMap } from './party-map'
import { voteShareNote } from './lines'
import type { CountyTurnout } from './turnout'

/** What the Hartă view draws, as far as it has been read: each figure's flags feed the alerts. */
export type HartaFigures = {
  /** The county reads the maps draw: the Putere election, and the Chamber 2020 and 2024 of Schimbare. */
  readonly maps: readonly (MapCounties | undefined)[]
  readonly tables?: readonly (Pick<ElectionUatTable, 'unmatched' | 'qualityDefaults' | 'qualityExceptions'> | undefined)[]
  readonly keyless?: boolean
  /** The county turnout read whose two presidential 2025 rounds the Prezență map compares. */
  readonly turnout?: CountyTurnout
  /** The presidential round the Putere map draws, when it draws one. */
  readonly president?: PresidentMap
}

/**
 * What a reader should know before the Hartă view's maps: alerts in amber read from every figure the maps draw,
 * then the platform's choices (owner, 29 November 2026).
 */
export function hartaNotes(figures: HartaFigures): { readonly alerts: readonly string[]; readonly facts: readonly string[] } {
  const alerts: string[] = []
  const seen = new Set<string>()
  for (const map of [...figures.maps, figures.president]) {
    if (!map || seen.has(map.ballot)) continue
    seen.add(map.ballot)
    const fallback = 'candidates' in map ? map.countyOrderFallback : mapLinesOf(map).some((line) => !map.national?.some((row) => row.line === line))
    if (fallback) alerts.push(t`${mapBallotLabel(map.ballot)}: în selector, opțiunile fără total național urmează după cele cu total național, în ordinea dată de suma voturilor din județele disponibile.`)
    const unchecked = map.counties.filter((county) => !county.verified).length
    if (unchecked) alerts.push(t`${mapBallotLabel(map.ballot)}: cifrele din ${unchecked} județe nu sunt încă toate verificate de platformă.`)
    if (map.counties.length < 42) alerts.push(t`${mapBallotLabel(map.ballot)}: ${42 - map.counties.length} județe nu sunt în date; pe hartă sunt punctate.`)
  }
  const tables = (figures.tables ?? []).filter((table) => table !== undefined)
  const unmatched = new Set(tables.flatMap((table) => table.unmatched.placeKeys)).size
  if (unmatched) alerts.push(t`Localități istorice fără corespondent pe harta actuală: ${unmatched}.`)
  if (figures.keyless) alerts.push(t`Lista selectată nu are o cheie publică de partid pentru această alegere. Ponderea este disponibilă numai pe județe.`)
  if (tables.some((table) => [...table.qualityDefaults, ...table.qualityExceptions.map(({ quality }) => quality)]
    .some((q) => q.status === 'UNCHECKED' || q.status === 'SUSPECT'))) alerts.push(t`Unele cifre pe localități sunt neverificate sau au defecte cunoscute.`)
  if (figures.turnout && figures.turnout.unchecked.some((day) => day === 'p2025a' || day === 'p2025b')) {
    alerts.push(t`Prezența pe județe la prezidențialele din 2025 nu e încă toată verificată de platformă.`)
  }
  return {
    alerts,
    facts: [
      voteShareNote(),
      t`Listele legate de partide de Transparenta.eu: „Alianța USR PLUS" (2020) la USR, „Alianța AUR" (europarlamentare 2024) la AUR.`,
      t`Camera, pe județe: cele 42 de circumscripții din țară; circumscripția din străinătate nu e pe hartă.`,
      t`Consiliile județene (2004–2024): listele fără cheie de partid sunt legate de partid după numele de pe buletin; o alianță județeană (de pildă „PSD+ALDE Dolj") rămâne la „Alte partide", iar partidul ei apare „fără listă" în acel județ. Bucureștiul: Consiliul General.`,
      t`Președinte: candidatul unui partid apare cu numele scurt al partidului, un independent cu numele de pe buletin; ordinea pornește de la totalurile naționale publicate. Pe județe sunt doar turul 2 din 2000 și turele din 2014–2025; turul 1 din 2024 a fost anulat.`,
      t`Listele fără cheie de partid rămân pe județe. Pentru un candidat fără cheie folosim voturile publicate când apare între primii doi în localitate. Sectoarele Bucureștiului apar în tabel.`,
      t`Pentru primării și fluxuri folosim ultimul mandat declarat pentru fiecare localitate în 2004, 2012 și 2016. În 2020 și 2024 folosim „primul la voturi — ales după regula turului unic (derivat din voturi)”, la data scrutinului decisiv, numai dacă rezultatul este final și fără egalitate. Un scrutin anulat nu acordă primăria. Dacă la votul decisiv sursa nu identifică toți candidații, nu stabilim primul la voturi, iar primăria apare la „Lipsă” (Moldova Nouă, la repetarea din 24 ianuarie 2021).`,
      t`O primărie este păstrată dacă liniile câștigătoare au cel puțin o familie politică în comun, în interpretarea folosită de Transparenta.eu la Partide. O alianță continuă familia fiecărui partid membru, iar familiile se păstrează la schimbări de nume și fuziuni. Alianțele fără apartenență documentată și trecerile între doi independenți sunt necomparabile; când același candidat independent (același nume pe buletin, în aceeași localitate) câștigă de două ori, tabelul o spune, dar primăria rămâne necomparabilă. Ponderea se calculează din primăriile păstrate și cele schimbate.`,
      t`Alianțe locale cu membri documentați de Transparenta.eu (8 decembrie 2026): Coaliția pentru Maramureș (2020): PSD, PNȚCD și PPU-SL (Europa Liberă, 22 septembrie 2020); PRO Caraș-Severin (2020): PSD, PRO România și ALDE (reper24, 21 iulie 2020); Alianța Social Liberală (Ilfov, 2020): PSD și ALDE (Expresul de Buftea, 4 octombrie 2020); Alianța Maghiară din Transilvania (2020): Partidul Civic Maghiar și Partidul Popular Maghiar din Transilvania (MTI, 20 octombrie 2020), unite într-un singur partid din 1 noiembrie 2022 (Telex, 2 noiembrie 2022); Alianța Electorală MPP–EMNP (2016): Partidul Civic Maghiar și Partidul Popular Maghiar din Transilvania (ProTV, 6 iunie 2016). Primele trei se sprijină numai pe presă. Comunitatea Rușilor Lipoveni din România este o singură organizație, nu o alianță (BEC, Hotărârea nr. 10/2020; ProTV, 7 iunie 2016).`,
      t`Localitățile istorice fără județ sunt numărate numai în totalul național.`,
      t`Pașii hărții: cinci pași egali între cel mai mic și cel mai mare județ (sau localitate) de pe hartă.`,
      t`Prezența pe hartă folosește numai ratele publicate. Tabelul păstrează și numărul celor care au votat și al celor înscriși.`,
      t`Diferențe: diferența dintre primii doi o calculează API-ul din voturile numărate; primul la voturi nu e numit „ales".`,
    ],
  }
}
