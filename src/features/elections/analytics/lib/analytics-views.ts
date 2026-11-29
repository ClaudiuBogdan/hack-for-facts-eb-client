import { t } from '@lingui/core/macro'
import { Flag, Landmark, Map as MapIcon, Users, Vote, type LucideIcon } from 'lucide-react'
import { ELECTIONS_ANALYTICS_VIEW_ORDER, ELECTIONS_ANALYTICS_VIEWS, type ElectionsAnalyticsView } from '@/schemas/elections-search'

/**
 * The five views and all 25 sections (owner, 2026-11-28: keep every tab).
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
        timp: { label: t`În timp`, title: t`Camera și Senatul, de la o alegere la alta`, state: 'drawn', note: t`Partidele cu cel puțin 3% la Cameră în 2020 sau în 2024; un partid care nu apare într-un an are un singur punct.` },
        fise: { label: t`Fișe`, title: t`Partid cu partid`, state: 'drawn', note: t`Sub cifră: schimbarea față de 2020, în puncte procentuale și în mandate.` },
        castiguri: { label: t`Câștiguri`, title: t`Cine a câștigat și cine a pierdut`, state: 'drawn', note: '' },
        ponderi: { label: t`Ponderi`, title: t`Cum s-au împărțit voturile la fiecare alegere`, state: 'drawn', note: '' },
        clasament: { label: t`Clasament`, state: 'waits', note: t`Clasamentul primăriilor 2016 / 2020 / 2024 așteaptă localele din 2016 și 2020.` },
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
        putere: { label: t`Putere`, state: 'later', note: t`Ponderea unui partid pe județe; pe localități, în interiorul unui județ.` },
        schimbare: { label: t`Schimbare`, state: 'later', note: t`Cât a câștigat sau a pierdut un partid între 2020 și 2024 (Camera), pe județe.` },
        primarii: { label: t`Primării`, state: 'waits', note: t`Primăriile păstrate sau schimbate așteaptă localele din 2016 și 2020 și primarul pe localitate.` },
        fluxuri: { label: t`Fluxuri`, state: 'waits', note: t`Fluxurile între partide așteaptă aceleași date.` },
        prezenta: { label: t`Prezență`, state: 'later', note: t`Schimbarea prezenței între două zile de vot, pe județe.` },
        diferente: { label: t`Diferențe`, state: 'later', note: t`Diferența dintre primii doi la primărie, 2024, în interiorul unui județ.` },
      }
    case 'prezenta':
      return {
        timp: { label: t`În timp`, title: t`Câți au votat la fiecare zi de vot, în toată țara`, state: 'drawn', note: t`Bara: câți au votat. Lângă ea, rata, unde e în date. Anii 1992–2019 apar când sunt publicați.` },
        judete: { label: t`Județe`, title: t`Prezența pe județe, la cinci zile de vot`, state: 'drawn', note: t`Parlamentarele lipsesc: prezența lor pe județe e doar în cele 43 de circumscripții. Alege un județ ca să-i vezi localitățile.` },
        localitati: { label: t`Localități`, title: t`Localitățile unui județ, la Cameră`, state: 'drawn', note: t`Rata de la Cameră, pe baza Camerei: se compară 2020 cu 2024, nu cu alte alegeri.` },
        strainatate: { label: t`Străinătate`, title: t`Votul din străinătate, din toate voturile, în toată țara`, state: 'drawn', note: t`Partea voturilor date în străinătate; înscrișii de acolo nu dau o rată.` },
        tip: { label: t`Tip`, title: t`Prezența după felul localității, la Cameră`, state: 'drawn', note: t`Rata fiecărui fel: cei care au votat împărțiți la înscriși, adunați din localitățile lui, pe baza Camerei.` },
      }
    case 'curse':
      return {
        diferente: { label: t`Diferențe`, title: t`Diferența dintre primii doi, în fiecare localitate`, state: 'drawn', note: '' },
        stranse: { label: t`Strânse`, title: t`Cele mai strânse curse`, state: 'drawn', note: '' },
        candidati: { label: t`Candidați`, title: t`Câți candidați a avut fiecare cursă`, state: 'drawn', note: '' },
        tip: { label: t`Tip`, title: t`Cel mai votat, după felul localității`, state: 'drawn', note: '' },
      }
  }
}

const HEAD: Readonly<Record<ElectionsAnalyticsView, () => Pick<ViewSpec, 'label' | 'icon' | 'question'>>> = {
  partide: () => ({ label: t`Partide`, icon: Users, question: t`Cum au votat românii partidele, de la o alegere la alta` }),
  mandate: () => ({ label: t`Mandate`, icon: Landmark, question: t`Cine a obținut mandatele la alegerile locale din 2024` }),
  harta: () => ({ label: t`Hartă`, icon: MapIcon, question: t`Unde e puternic fiecare partid` }),
  prezenta: () => ({ label: t`Prezență`, icon: Vote, question: t`Câți au votat, unde și când` }),
  curse: () => ({ label: t`Curse`, icon: Flag, question: t`Cât de strânse au fost cursele pentru primărie` }),
}

/** One view, named in the current language. */
export function viewSpec(view: ElectionsAnalyticsView, county?: string): ViewSpec {
  const names = namesOf(view)
  const sections = ELECTIONS_ANALYTICS_VIEWS[view].map((key) => {
    const named = names[key] as Named
    if (view === 'mandate' && county === 'B' && key === 'consiliu') {
      return { key, label: t`Consiliul General`, title: t`Repartizarea mandatelor în Consiliul General`, state: named.state, note: named.note }
    }
    return { key, title: named.title ?? named.label, label: named.label, state: named.state, note: named.note }
  })
  return { key: view, ...HEAD[view](), sections }
}

/** The five views in the bar's order. */
export function viewSpecs(): readonly ViewSpec[] {
  return ELECTIONS_ANALYTICS_VIEW_ORDER.map(view => viewSpec(view))
}

/** A section's element id: the view and the section, so two views' sections never share one. */
export const sectionId = (view: ElectionsAnalyticsView, section: string) => `${view}-${section}`
