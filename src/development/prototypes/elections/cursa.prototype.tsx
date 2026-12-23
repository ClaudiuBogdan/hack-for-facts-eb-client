import type { PrototypeDefinition } from '@/development/harness/entry'
import { ContestPage } from './cursa/page'

/**
 * One contest's page, `/alegeri/contest/$contestKey`, rethought with the election page (owner, 22 December 2026). It
 * takes the election page's marks, so the two read as one; live from the API: `&cursa=<contest key>`.
 */
export const prototype = {
  title: 'Alegeri — pagina unui scrutin',
  spec: 'docs/design/elections/pages.md',
  standalone: true,
  variants: {
    cursa: {
      title: 'Rezultatul, trecutul și locul',
      component: ContestPage,
      note: 'The answer and a hundred votes in the head; every candidate; the localities on a county’s map; the same office here before; what else was voted that day.',
    },
  },
} satisfies PrototypeDefinition
