import type { ElectionsCurseYear } from '@/schemas/elections-search'
import { raceDayNote } from './curse-notes'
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
  readonly gapYear?: ElectionsCurseYear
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
  const gapNote = figures.gapYear && raceDayNote(figures.gapYear)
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
      t`Președinte: candidatul unui partid apare cu numele scurt al partidului, un independent cu numele de pe buletin; ordinea pornește de la totalurile naționale publicate. Voturile pe județe sunt disponibile pentru ambele tururi din 2000 și pentru tururile din 2014–2025. Prezența este afișată doar unde există o rată publicată. Primul tur din 2024 a fost anulat.`,
      t`Listele fără cheie de partid rămân pe județe. Pentru un candidat fără cheie folosim voturile publicate când apare între primii doi în localitate. Sectoarele Bucureștiului apar în tabel.`,
      t`Pentru primării și fluxuri folosim ultimul mandat declarat pentru fiecare localitate în 2004, 2012 și 2016. În 2020 și 2024 folosim „primul la voturi — ales după regula turului unic (derivat din voturi)”, la data scrutinului decisiv, numai dacă rezultatul este final și fără egalitate. Un scrutin anulat nu acordă primăria. Dacă la votul decisiv sursa nu identifică toți candidații, nu stabilim primul la voturi, iar primăria apare la „Lipsă” (Moldova Nouă, la repetarea din 24 ianuarie 2021).`,
      t`Sunt numărate primăriile. Cele șase linii politice care apar cel mai des la cele două capete ale comparației sunt numite separat. Restul intră la „Alte”.`,
      t`O primărie este păstrată dacă liniile câștigătoare au cel puțin o familie politică în comun, în interpretarea folosită de Transparenta.eu la Partide. O alianță continuă familia fiecărui partid membru, iar familiile se păstrează la schimbări de nume și fuziuni. Astfel, PUR a devenit PC în 2005, iar PC a fuzionat cu PLR în ALDE în 2015: la primării, un câștigător PUR, PC, USL sau ALDE continuă aceeași familie. Alianțele fără apartenență documentată și trecerile între doi independenți sunt necomparabile; când același candidat independent (același nume pe buletin, în aceeași localitate) câștigă de două ori, tabelul o spune, dar primăria rămâne necomparabilă. Ponderea se calculează din primăriile păstrate și cele schimbate.`,
      t`Alianțe locale cu membri documentați de Transparenta.eu (8 decembrie 2026): Coaliția pentru Maramureș (2020): PSD, PNȚCD și PPU-SL (Europa Liberă, 22 septembrie 2020); PRO Caraș-Severin (2020): PSD, PRO România și ALDE (reper24, 21 iulie 2020); Alianța Social Liberală (Ilfov, 2020): PSD și ALDE (Expresul de Buftea, 4 octombrie 2020); Alianța Maghiară din Transilvania (2020): Partidul Civic Maghiar și Partidul Popular Maghiar din Transilvania (MTI, 20 octombrie 2020), unite într-un singur partid din 1 noiembrie 2022 (Telex, 2 noiembrie 2022); Alianța Electorală MPP–EMNP (2016): Partidul Civic Maghiar și Partidul Popular Maghiar din Transilvania (ProTV, 6 iunie 2016). Primele trei se sprijină numai pe presă. Comunitatea Rușilor Lipoveni din România este o singură organizație, nu o alianță (BEC, Hotărârea nr. 10/2020; ProTV, 7 iunie 2016).`,
      t`Alianțe locale care au câștigat câte o primărie, cu membri documentați de Transparenta.eu (8 decembrie 2026): Bistrița-Năsăud (2020), cele 42 de liste „Alianța pentru …”: PSD, ALDE și PRO România (BEJ nr. 6, hotărârile din 10 august 2020); Bicaz și Târgu Neamț (2020): PSD și PPU-SL (BEJ nr. 29 Neamț, lista din 13 august 2020); Prahova (2020), zece liste „Alianța pentru …”: PSD și PPU-SL, iar Alianța PRO Starchiojd: PSD și PRO România (Newsweek, 11 septembrie 2020); Șag: PSD, ALDE și Partidul Republican în 2020 (Newsweek, 11 septembrie 2020), PSD și PUSL în 2024 (BEJ nr. 37 Timiș, Decizia nr. 65/2024); Cenei (2020): PSD și Partidul Republican (Newsweek, 11 septembrie 2020); Balș (2020): PSD și PRO România, cu „P.r.” din numele listei citit ca PRO România (Gazeta Oltului, 12 august 2020); Cogealac (2020): PSD și PNȚCD (Replica, 29 septembrie 2020); Bacău (2020): PNL, USR și PLUS (numele listei; Puterea, 19 septembrie 2020); Sectorul 4 (2020): PSD și PPU-SL (Newsweek, 31 iulie 2020); Sectorul 3 (2020): PRO România și Partidul București 2020 (Newsweek, 11 septembrie 2020). Partidul Republican și Partidul București 2020 nu au o identitate stabilită în date, așa că aceste primării se compară numai prin ceilalți membri. Bistrița-Năsăud, Neamț și Șag 2024 se sprijină pe hotărâri și liste ale birourilor electorale; celelalte, pe articole de presă. La Bacău membrii apar și în numele listei, iar la Vălenii de Munte îi confirmă și ziarul primăriei.`,
      t`Alianțe județene din 2012 cu membri documentați de Transparenta.eu (12 decembrie 2026). Lista semnelor electorale a Biroului Electoral Central (Monitorul Oficial nr. 275/2012) confirmă că toate cele 16 liste de mai jos sunt alianțe electorale, dar nu le numește membrii. Membrii vin din presa din 2012 (la Ialomița și Brăila, din revista Sfera Politicii nr. 5/2012 și din articole retrospective din 2015), nu dintr-o hotărâre a unui birou electoral. Partenerii numiți numai de surse slabe nu sunt numărați. Mișcarea Creștin-Liberală (Arad): PDL și PER (Gândul, 11 iunie 2012); Alianța Electorală Populară Progresistă Europeană Liberală (A.P.E.L., Neamț): PDL, UNPR și PNȚCD (Evenimentul Zilei, 5 aprilie 2012; Sfera Politicii nr. 5/2012); Mișcarea pentru Noul Mehedinți: PDL, UNPR, PNȚCD și PER (Evenimentul Zilei, 2 aprilie 2012); Mișcarea pentru Botoșani: PDL (Botoșăneanul, 15 martie 2012); Alianța pentru Argeș și Muscel: PDL și PNȚCD (Adevărul, 30 mai 2012); Alianța pentru Teleorman: PDL și PNȚCD (B1TV, 11 iunie 2012; Sfera Politicii nr. 5/2012); Alianța pentru Bacău: PDL — UNPR i s-a alăturat, scrie Ziarul de Gardă (Bacău) la 26 aprilie 2012, dar a avut liste proprii în unele comune (același ziar, 4 mai 2012), așa că nu e numărat; Uniunea Social Populară (Hunedoara): PDL, UNPR și PNȚCD (Gândul, 29 aprilie 2012); Alianța pentru Ialomița: PDL și UNPR (Știri pe Surse, 16 octombrie 2015); Alianța Popular-Creștină (Călărași): PDL, UNPR și PNȚCD (Expres de Călărași, 19 iunie 2012; Sfera Politicii nr. 5/2012); Alianța pentru Viitorul Brăilei: PDL, UNPR și PNȚCD (Știri pe Surse, 22 septembrie 2015); Alianța pentru Mureș: PDL, UNPR și PER (Adevărul, 2 mai 2012); Alianța pentru Progres (Galați): PDL și UNPR (Monitorul de Galați, 29 aprilie 2012); Alianța pentru Vrancea: PDL și UNPR (Ziarul de Vrancea, 1 octombrie 2012); Mișcarea pentru Noul Giurgiu: PDL și PER (Adevărul, 6 iunie 2012); Uniunea pentru Timiș: PNȚCD și Forumul Democrat al Germanilor din România (Gândul, 11 mai 2012), nu o alianță a PDL. Uniunea pentru Maramureș PDL UNPR (2012) nu e printre cele 16: își are membrii în numele listei.`,
      t`Rămân necomparabile: Alianța Național Țărănistă (Poienarii de Argeș, 2020) este un partid separat, înființat în 2019 de foști membri PNȚCD (Mediafax, 7 februarie 2020); Forța Civică Maghiară (Căpâlnița, 2024) este un partid înregistrat în 2023, care se declară succesorul spiritual al Partidului Civic Maghiar, dar nu face parte din Alianța Maghiară din Transilvania (Actual de Cluj, 19 aprilie 2023); Asociația Partida Romilor „Pro-Europa” (Brăhășești, 2016) este o organizație a romilor, nu un partid (FUEN); despre Blocul Suveranist Român (Dioști, 2024) nu am stabilit dacă e partid sau alianță; pentru Coaliția pentru Baia Mare (2016) sursele numesc diferit membrii și susținătorii ei, așa că componența nu e confirmată (Adevărul, 26 aprilie 2016; Agerpres, 5 august 2019).`,
      t`Localitățile istorice fără județ sunt numărate numai în totalul național.`,
      t`Pașii hărții: cinci pași egali între cel mai mic și cel mai mare județ (sau localitate) de pe hartă.`,
      t`Prezența pe hartă folosește numai ratele publicate. Tabelul păstrează și numărul celor care au votat și al celor înscriși.`,
      ...(gapNote ? [gapNote] : []),
      t`Diferențe: diferența dintre primii doi o calculează API-ul din voturile numărate; primul la voturi nu e numit „ales".`,
    ],
  }
}
