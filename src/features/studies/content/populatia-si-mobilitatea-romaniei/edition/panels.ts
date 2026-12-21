import { captions } from './captions'
import { navigation } from './outline'

function panel(label: string, decemberChapter: number, method: string) {
  return [label, navigation.fromDecember(decemberChapter, method), method] as const
}

export const panels = {
  localitati: panel(captions.localitati.label, 4, 'teritorii-și-mutări'),
  metro: panel(captions.metro.label, 4, 'teritorii-și-mutări'),
  sold: panel(captions.sold.label, 4, 'teritorii-și-mutări'),
  d09: panel(captions.d09.label, 4, 'teritorii-și-mutări'),
  d10: panel(captions.d10.label, 9, 'teritorii-și-mutări'),
  d01: panel(captions.d01.label, 1, 'istorie-și-distribuție'),
  distributie: panel(captions.distributie.label, 1, 'istorie-și-distribuție'),
  d02: panel(captions.d02.label, 4, 'teritorii-și-mutări'),
  rural: panel(captions.rural.label, 5, 'aceleași-comune-la-două-recensăminte'),
  history: panel(captions.history.label, 1, 'istorie-și-distribuție'),
  d07: panel(captions.d07.label, 3, 'generații'),
  copii: panel(captions.copii.label, 3, 'generații'),
  d05: panel(captions.d05.label, 2, 'migrație-și-populație-rezidentă'),
  moves: panel(captions.moves.label, 4, 'teritorii-și-mutări'),
  ilfov: panel(captions.ilfov.label, 4, 'bucurești-și-ilfov'),
  economie: panel(captions.economie.label, 7, 'locuințe-muncă-și-școală'),
  d12: panel(captions.d12.label, 7, 'locuințe-și-muncă'),
  judete: panel(captions.judete.label, 8, 'locul-de-muncă'),
  work: panel(captions.work.label, 8, 'locul-de-muncă'),
  sate: panel(captions.sate.label, 5, 'cât-de-departe-este-orașul-de-sat'),
  scoli: panel(captions.scoli.label, 3, 'copii-și-școli'),
  d16: panel(captions.d16.label, 6, 'orașe-și-licee'),
  // Both comparisons use the administrative threshold (December 10, now chapter 8).
  spitale: panel(captions.spitale.label, 10, 'ce-am-verificat-despre-spitale'),
  access: panel(captions.access.label, 10, 'ce-am-verificat-despre-spitale'),
  vecini: panel(captions.vecini.label, 10, 'ce-am-numărat-la-granița-comunelor'),
  finante: panel(captions.finante.label, 10, 'ce-înseamnă-acoperirea-cheltuielilor'),
  budget: panel(captions.budget.label, 10, 'bugete'),
} as const
