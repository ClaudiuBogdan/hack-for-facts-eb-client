import type { PrototypeDefinition } from '@/development/harness/entry'
import { SintezaVariant } from './study-page.sinteza'

/**
 * The study page in the owner's chosen direction, „Sinteză" (8 December 2026):
 * the base the production article (`src/features/studies/components/study-article-page.tsx`)
 * was promoted from, kept to iterate on. The other directions were removed
 * after the promotion. Real study record, claim ledger, prose and figure data.
 */
export const prototype = {
  title: 'Studies — whole page, Sinteză',
  spec: 'DESIGN.md §Editorial & long-form (Studies)',
  variants: {
    sinteza: { title: 'Sinteză', component: SintezaVariant, note: 'owner pick: magazine page with the book’s contents, reading bar and footer' },
  },
} satisfies PrototypeDefinition
