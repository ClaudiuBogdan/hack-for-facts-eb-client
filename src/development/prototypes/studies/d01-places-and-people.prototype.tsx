import type { PrototypeDefinition } from '@/development/harness/entry'
import { Comparison, Half, Morph } from '@/features/studies/content/populatia-si-mobilitatea-romaniei/findings/d01-places-and-people'

export const prototype = {
  title: 'Finding 1 — places and people',
  spec: 'hack-for-facts-eb-scrapper/experimental/romania-commuting-study/editorial/DESCOPERIRI.md',
  compare: ['comparison'],
  variants: {
    half: { title: 'Jumătate din țară', component: Half },
    comparison: { title: 'Localități și locuitori', component: Comparison },
    morph: { title: 'Morph', component: Morph, note: 'one map: the equal dots grow into circles sized by residents (canvas); hover a circle for its locality; pick a group to see it alone' },
  },
} satisfies PrototypeDefinition
