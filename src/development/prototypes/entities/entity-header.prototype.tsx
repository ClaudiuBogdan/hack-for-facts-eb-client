import type { PrototypeDefinition } from '@/development/harness/entry'
import { EntityHeaderCalm } from './entity-header.calm'
import { EntityHeaderClamp } from './entity-header.clamp'
import { EntityHeaderSize } from './entity-header.size'

/**
 * The entity page's header: how a long institution name reads on a phone, and how current the figures are.
 * Spec: docs/design/entities/features/entity-header.md. Every version shares the latest-report line, the word-cased
 * name, the one-line compact bar and the live page's scroll mechanics; only the title's treatment differs.
 *
 * Deep links: `?v=size&entity=xlong` (entity: short, medium, long, xlong, word).
 */
export const prototype = {
  title: 'Antetul paginii entității',
  spec: 'docs/design/entities/features/entity-header.md',
  variants: {
    size: { title: 'A · Mărimea după lungime', component: EntityHeaderSize },
    clamp: { title: 'B · Trei rânduri, apoi „arată tot”', component: EntityHeaderClamp },
    calm: { title: 'C · Titlu calm și un rând de fapte', component: EntityHeaderCalm },
  },
  compare: ['size', 'clamp', 'calm'],
} satisfies PrototypeDefinition
