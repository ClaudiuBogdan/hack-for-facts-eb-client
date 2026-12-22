import type { PrototypeDefinition } from '@/development/harness/entry'
import { ParliamentBars, ParliamentText } from './parliament.page'

/** The act page's row about the law's way through Parliament, for the owner's choice. Live reads from the dev API. */
export const prototype = {
  title: 'Legislație: parcursul în Parlament (prototip, 22 decembrie)',
  variants: {
    text: { title: 'A. Cifrele în text', component: ParliamentText },
    bare: { title: 'B. Cu o bară pentru fiecare vot', component: ParliamentBars },
  },
} satisfies PrototypeDefinition
