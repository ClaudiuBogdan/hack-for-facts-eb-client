import { AgeStructure } from './d07-age-structure'
import { Comparison } from './d01-places-and-people'
import { Communes } from './d02-rural-and-metropolitan'
import { MetroChange } from './d09'
import { SchoolTowns } from './d16'
import { Workplace } from './work'
import { HomesAndWork } from './d12'
import { Boundaries } from './d10'
import { RoadAccess } from './access'
import { PopulationBalance } from './d05'
import { PovertyRisk } from './poverty'
import { Moves } from './moves'
import { CensusHistory } from './history'
import { CommuneBudgets } from './budget'

export const findings = {
  d07: { title: 'Populația pe vârste', component: AgeStructure },
  d01: { title: 'Localități și locuitori', component: Comparison },
  d02: { title: 'Comunele și teritoriile metropolitane', component: Communes },
  d09: { title: 'Împrejurimi', component: MetroChange },
  d16: { title: 'Licee', component: SchoolTowns },
  work: { title: 'Muncă', component: Workplace },
  d12: { title: 'Locuințe', component: HomesAndWork },
  d10: { title: 'Delimitări', component: Boundaries },
  access: { title: 'Acces la oraș', component: RoadAccess },
  d05: { title: 'Bilanț', component: PopulationBalance },
  poverty: { title: 'Sărăcie', component: PovertyRisk },
  moves: { title: 'Domiciliu', component: Moves },
  history: { title: 'Recensăminte', component: CensusHistory },
  budget: { title: 'Bugete', component: CommuneBudgets },
}
