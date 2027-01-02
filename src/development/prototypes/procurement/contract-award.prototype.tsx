import type { PrototypeDefinition } from '@/development/harness/entry'
import { AwardAzi, AwardBenzi, AwardFisa } from './contract-award/variants'

/**
 * One awarded contract's page (`/procurement/contract-awards/$id`) on real
 * contracts, read live (`&c=<key>`, `contract-award/samples.ts`). See
 * `docs/design/procurement/features/contract-award-page.md`.
 */
export const prototype = {
  title: 'Awarded contract page',
  spec: 'docs/design/procurement/features/contract-award-page.md',
  variants: {
    azi: { title: 'Azi: today’s page', component: AwardAzi, note: 'The page as it is.' },
    fisa: { title: 'Fișa: one sheet, then the context', component: AwardFisa, note: 'The direct purchase’s shape: the value, one grid of facts, what was bought; the institution’s year and the history between them in a tinted band.' },
    benzi: { title: 'Benzi: four figures, a bar, a band per question', component: AwardBenzi, note: 'The institution’s and the firm’s shape: a pinned bar, four figures that lead to their band, a band for each question.' },
  },
  compare: ['fisa', 'benzi'],
} satisfies PrototypeDefinition
