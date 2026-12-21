import { approvedChapters } from './edition/structure'
import { themes } from './edition/themes'

export const studyTitle = 'România dincolo de granițele administrative'
export const studySubtitle = 'Unde locuim, unde muncim și cum ne deplasăm, la sat și la oraș.'

type Card = { key: string; label: string; title: string; detail: string; scene: number | 'city' | 'landscape' }

export const cards: Card[] = [
  { key: 'catalogue', label: 'Studii', title: 'România în date', detail: 'Studii, hărți și analize pe baza datelor publice.', scene: 'landscape' },
  { key: 'article', label: 'Studiu', title: studyTitle, detail: studySubtitle, scene: 'city' },
  { key: 'visuals', label: 'Sinteză vizuală', title: 'România pe scurt', detail: 'Populație, locuințe, muncă și servicii în hărți și grafice.', scene: 'landscape' },
  { key: 'demography', label: 'Analiză demografică', title: 'Cum se schimbă populația României?', detail: 'Generații, domiciliu și populație rezidentă.', scene: 2 },
  { key: 'methodology', label: 'Metodologie și surse', title: 'Cum am ajuns la rezultate?', detail: 'Sursele, calculele și limitele studiului despre populația României.', scene: 7 },
  { key: 'play', label: 'Play', title: 'Cât de bine îți cunoști localitatea?', detail: 'Descoperă datele despre comuna sau orașul tău.', scene: 1 },
  { key: 'editions', label: 'Ediții și corecturi', title: studyTitle, detail: 'Istoricul edițiilor și al corecturilor aduse studiului.', scene: 8 },
  ...approvedChapters.map(c => ({
    key: c.id, label: 'Capitolul ' + c.number, title: c.title.ro, detail: c.summary.ro, scene: c.number,
  })),
  ...themes.map(t => ({
    key: 'theme-' + t.id, label: t.label, title: t.question, detail: studyTitle, scene: t.art,
  })),
]
