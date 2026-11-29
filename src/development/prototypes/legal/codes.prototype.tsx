import type { PrototypeDefinition } from '@/development/harness/entry'
import { CodesPrototype } from './codes.page'

/**
 * The codes and basic laws on the legislation hub, for the owner's review before promotion (spec
 * docs/superpowers/specs/2026-11-29-legislation-hub-codes-design.md). Live reads from the dev API.
 */
export const prototype = {
  title: 'Legislație — Codurile (prototip, 29 noiembrie)',
  spec: 'docs/superpowers/specs/2026-11-29-legislation-hub-codes-design.md',
  variants: {
    banda: {
      title: 'Codurile și legile de bază, sub cifrele-cheie',
      component: CodesPrototype,
      note: 'Owner, 28–29 November 2026: 16 acts (the 11 codes and the laws people call codes); layout A, its own band under the key figures; the six most looked-for first, the rest behind „Arată toate"; good on a desktop and a phone. A name links to its act page only when the current text is there (root, 29 November 2026); otherwise the row says the current text is not here yet. Live API.',
    },
  },
} satisfies PrototypeDefinition
