import type { PrototypeDefinition } from '@/development/harness/entry'
import { ColoanaVariant } from './article-opening.coloana'
import { CopertaVariant } from './article-opening.coperta'
import { MargineSerifVariant, MargineVariant } from './article-opening.margine'

/**
 * The opening of a study's article (header, chapter list, a shell chapter, the
 * written chapter with its figure), in three skeletons. Real study record,
 * claim ledger, chapter 2 prose and figure; only the page around them differs.
 * Judge one at a time (`?v=margine`): side by side each gets half a screen,
 * which none of them is designed for.
 */
export const prototype = {
  title: 'Studies — article opening',
  spec: 'DESIGN.md §Editorial & long-form (Studies)',
  variants: {
    coloana: { title: 'A · Coloană', component: ColoanaVariant, note: 'one centred measure; the figure breaks out, notes under it' },
    margine: { title: 'B · Margine', component: MargineVariant, note: 'chapter rail that follows; figure notes beside the drawing, in the margin' },
    'margine-serif': { title: 'B′ · Margine, serif prose', component: MargineSerifVariant, note: 'typography question for the owner: prose and standfirst in a serif (system stack, comparison only)' },
    coperta: { title: 'C · Copertă', component: CopertaVariant, note: 'full-bleed cover with headline numbers; chapter index with summaries; figures in bands' },
  },
  compare: ['margine'],
} satisfies PrototypeDefinition
