import { t } from '@lingui/core/macro'
import { Flag, Landmark, ListChecks, Map as MapIcon, Users, Vote, type LucideIcon } from 'lucide-react'
import { ELECTIONS_ANALYTICS_VIEW_ORDER, ELECTIONS_ANALYTICS_VIEWS, type ElectionsAnalyticsView, type ElectionsMapBallotKey } from '@/schemas/elections-search'
import { isPresidentBallot, mapBallotLabel } from './party-map'

/**
 * The six views and their sections (owner, 2026-11-28: keep every tab; 2026-12-01: the referendums' view).
 * The keys are the address's (`ELECTIONS_ANALYTICS_VIEWS`); here they get
 * their names, icons and what each section says until it is drawn:
 * - `drawn`: drawn from the API's figures;
 * - `later`: the API serves it; it is drawn in its own change („În curând");
 * - `waits`: it needs figures the API does not serve yet („Încă nu e în date").
 */
export type SectionState = 'drawn' | 'later' | 'waits'
export type SectionSpec = { readonly key: string; readonly label: string; readonly title: string; readonly state: SectionState; readonly note: string }
export type ViewSpec = { readonly key: ElectionsAnalyticsView; readonly label: string; readonly icon: LucideIcon; readonly question: string; readonly sections: readonly SectionSpec[] }

type Named = Omit<SectionSpec, 'key' | 'title'> & { readonly title?: string }

function namesOf(view: ElectionsAnalyticsView): Readonly<Record<string, Named>> {
  switch (view) {
    case 'partide':
      return {
        timp: { label: t`În timp`, title: t`Camera, Senatul și Parlamentul European, de la o alegere la alta`, state: 'drawn', note: t`Partidele și alianțele cu cel puțin 3% la cel puțin o alegere. O linie leagă doar alegeri la rând la care a candidat; o listă dintr-o singură alegere e un punct.` },
        fise: { label: t`Fișe`, title: t`Partid cu partid`, state: 'drawn', note: t`Sub cifră: schimbarea față de 2020, în puncte procentuale și în mandate.` },
        castiguri: { label: t`Câștiguri`, title: t`Cine a câștigat și cine a pierdut`, state: 'drawn', note: '' },
        ponderi: { label: t`Ponderi`, title: t`Cum s-au împărțit voturile la fiecare alegere`, state: 'drawn', note: '' },
        clasament: { label: t`Clasament`, state: 'waits', note: t`Clasamentul primăriilor 2016 / 2020 / 2024 așteaptă ca API-ul să numească primarul ales în fiecare localitate; localele din 2016 și 2020 sunt deja în date.` },
      }
    case 'mandate':
      return {
        primarii: { label: t`Primării`, title: t`Primăriile, pe partide`, state: 'drawn', note: '' },
        alegeri: { label: t`Pe alegeri`, title: t`Primăriile, la ultimele trei alegeri locale`, state: 'drawn', note: '' },
        consiliu: { label: t`Consiliul județean`, title: t`Consiliile județene, cele două repartizări`, state: 'drawn', note: '' },
        judete: { label: t`Județe`, title: t`Cine are cele mai multe primării, pe județe`, state: 'drawn', note: '' },
        consilieri: { label: t`Consilieri locali`, title: t`Consilierii locali, pe partide`, state: 'drawn', note: '' },
      }
    case 'harta':
      return {
        putere: { label: t`Putere`, state: 'drawn', ...putereText() },
        schimbare: { label: t`Schimbare`, title: t`Cât a câștigat sau a pierdut un partid, la Cameră, 2020–2024`, state: 'drawn', note: t`Schimbarea părții din voturile valabile, în puncte procentuale, județ cu județ.` },
        primarii: { label: t`Primării`, state: 'waits', note: t`Primăriile păstrate sau schimbate așteaptă ca API-ul să numească primarul ales în fiecare localitate; localele din 2016 și 2020 sunt deja în date.` },
        fluxuri: { label: t`Fluxuri`, state: 'waits', note: t`Fluxurile între partide așteaptă aceleași date: primarul ales în fiecare localitate.` },
        prezenta: { label: t`Prezență`, title: t`Cum s-a schimbat prezența între cele două tururi din 2025`, state: 'drawn', note: t`Din ratele date de API pe județe, pe aceeași bază în ambele tururi.` },
        diferente: { label: t`Diferențe`, title: t`Diferența dintre primii doi la primărie, în localitățile unui județ`, state: 'drawn', note: t`Primul la voturi nu este un mandat: diferența e numărătoarea, nu rezultatul validat.` },
      }
    case 'prezenta':
      return {
        timp: { label: t`În timp`, title: t`Câți au votat la fiecare zi de vot, 1990–2025, în toată țara`, state: 'drawn', note: t`Bara: câți au votat, pe aceeași scară pentru toate zilele. Lângă ea, rata, unde o dă API-ul; sub ea, înscrișii pe liste.` },
        judete: { label: t`Județe`, title: t`Prezența pe județe, la zilele de vot care o dau`, state: 'drawn', note: t`Parlamentarele lipsesc: prezența lor pe județe e doar în cele 43 de circumscripții. Alege un județ ca să-i vezi localitățile.` },
        localitati: { label: t`Localități`, title: t`Localitățile unui județ, la Cameră`, state: 'drawn', note: t`Cei care au votat și înscrișii pe liste, la Cameră, 2020 și 2024; rata, doar unde o dă API-ul.` },
        strainatate: { label: t`Străinătate`, title: t`Votul din străinătate, din toate voturile, în toată țara`, state: 'drawn', note: t`Partea voturilor date în străinătate; înscrișii de acolo nu dau o rată.` },
        tip: { label: t`Tip`, title: t`Prezența după felul localității, la Cameră`, state: 'drawn', note: t`Pentru fiecare fel: de la cea mai mică la cea mai mare rată dată de API localităților lui.` },
      }
    case 'curse':
      return {
        diferente: { label: t`Diferențe`, title: t`Diferența dintre primii doi, în fiecare localitate`, state: 'drawn', note: '' },
        stranse: { label: t`Strânse`, title: t`Cele mai strânse curse`, state: 'drawn', note: '' },
        candidati: { label: t`Candidați`, title: t`Câți candidați a avut fiecare cursă`, state: 'drawn', note: '' },
        tip: { label: t`Tip`, title: t`Cel mai votat, după felul localității`, state: 'drawn', note: '' },
      }
    case 'referendum':
      return {
        rezultate: { label: t`Rezultate`, title: t`Întrebările și răspunsurile, la fiecare referendum`, state: 'drawn', note: t`Partea fiecărui răspuns din voturile valabile, cum o dă API-ul; validitatea, cum a fost publicată.` },
        harta: { label: t`Hartă`, title: t`Unde s-a votat „Da”, pe județe`, state: 'drawn', note: t`Partea răspunsului „Da” din voturile valabile ale fiecărui județ.` },
        prezenta: { label: t`Prezență`, title: t`Câți au votat la fiecare referendum`, state: 'drawn', note: t`Cei care au votat și înscrișii pe liste; rata, doar unde o dă API-ul.` },
      }
  }
}

const HEAD: Readonly<Record<ElectionsAnalyticsView, () => Pick<ViewSpec, 'label' | 'icon' | 'question'>>> = {
  partide: () => ({ label: t`Partide`, icon: Users, question: t`Cum au votat românii partidele, de la o alegere la alta` }),
  mandate: () => ({ label: t`Mandate`, icon: Landmark, question: t`Cine a obținut mandatele la alegerile locale din 2024` }),
  harta: () => ({ label: t`Hartă`, icon: MapIcon, question: t`Unde e puternic fiecare partid` }),
  prezenta: () => ({ label: t`Prezență`, icon: Vote, question: t`Câți au votat, unde și când` }),
  curse: () => ({ label: t`Curse`, icon: Flag, question: t`Cât de strânse au fost cursele pentru primărie` }),
  referendum: () => ({ label: t`Referendumuri`, icon: ListChecks, question: t`Ce au hotărât românii la referendumuri, 1991–2019` }),
}

/** One view, named in the current language. */
/**
 * Hartă › Putere's title and caption, by the election shown (owner, 1 December 2026): a presidential round maps a
 * candidate; the caption names the election, and the localities only where they are drawn (the Chamber 2024).
 */
export function putereText(ballot: ElectionsMapBallotKey = 'c2024'): { readonly title: string; readonly note: string } {
  const shown = mapBallotLabel(ballot)
  if (isPresidentBallot(ballot)) return { title: t`Unde e puternic un candidat`, note: t`Partea candidatului din voturile valabile ale fiecărui județ, la ${shown}.` }
  if (ballot === 'c2024') return { title: t`Unde e puternic un partid`, note: t`Partea partidului din voturile valabile ale fiecărui județ, la Camera 2024; cu un județ ales, a fiecărei localități.` }
  return { title: t`Unde e puternic un partid`, note: t`Partea partidului din voturile valabile ale fiecărui județ, la ${shown}.` }
}

/** A view's sections; Hartă's Putere follows the election shown (`ballot`, the address's `alegere`). */
export function viewSpec(view: ElectionsAnalyticsView, county?: string, ballot?: ElectionsMapBallotKey): ViewSpec {
  const names = namesOf(view)
  const sections = ELECTIONS_ANALYTICS_VIEWS[view].map((key) => {
    const named = names[key] as Named
    if (view === 'mandate' && county === 'B' && key === 'consiliu') {
      return { key, label: t`Consiliul General`, title: t`Repartizarea mandatelor în Consiliul General`, state: named.state, note: named.note }
    }
    if (view === 'harta' && key === 'putere' && ballot) return { key, label: named.label, state: named.state, ...putereText(ballot) }
    return { key, title: named.title ?? named.label, label: named.label, state: named.state, note: named.note }
  })
  return { key: view, ...HEAD[view](), sections }
}

/** The six views in the bar's order. */
export function viewSpecs(): readonly ViewSpec[] {
  return ELECTIONS_ANALYTICS_VIEW_ORDER.map(view => viewSpec(view))
}

/** A section's element id: the view and the section, so two views' sections never share one. */
export const sectionId = (view: ElectionsAnalyticsView, section: string) => `${view}-${section}`
