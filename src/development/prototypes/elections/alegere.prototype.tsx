import type { PrototypeDefinition } from '@/development/harness/entry'
import { MapBeside } from './alegere/harta'
import { ResultsFirst } from './alegere/rezultat'

/**
 * One election's page, `/alegeri/$electionKey`, rethought (owner, 22 December 2026: „much better design, more visual
 * and intuitive"). Two directions over one data layer, live from the API, on eleven real cases: `&alegere=<key>`.
 */
export const prototype = {
  title: 'Alegeri — pagina unei alegeri',
  spec: 'docs/design/elections/pages.md',
  standalone: true,
  variants: {
    rezultat: {
      title: 'A · Rezultatul întâi',
      component: ResultsFirst,
      note: 'The answer and its picture in the head, the other years as one strip, then the ranking, the counties, the turnout. Works without counties (1996).',
    },
    harta: {
      title: 'B · Harta și clasamentul',
      component: MapBeside,
      note: 'One board: a switch, the map, the ranking; a county changes the ranking. Without counties, a hundred votes take the map’s place. Every edition as a row under it.',
    },
  },
  compare: ['rezultat', 'harta'],
} satisfies PrototypeDefinition
