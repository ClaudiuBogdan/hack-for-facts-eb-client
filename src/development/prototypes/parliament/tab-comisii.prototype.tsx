import type { PrototypeDefinition } from '@/development/harness/entry'
import { ChambersVariant, FlatVariant, TypesVariant } from './tab-comisii.variants'

/**
 * The Comisii list as its own page, in the front-door look (owner, 9 December 2026: each tab designed). Rationale:
 * `agent-sessions/client-parliament-20261208/design-tabs/comisii/RATIONALE.md`.
 *
 *   /development/parliament/tab-comisii?v=a   the two chambers side by side
 *   /development/parliament/tab-comisii?v=b   one alphabetical list, as a table
 *   /development/parliament/tab-comisii?v=c   by type, the filters in a rail
 *
 * Today's address keys work on each: `chamber`, `legislatura`, `tip`, `q`.
 */
export const prototype = {
  title: 'Parliament tab: Comisii',
  variants: {
    a: { title: 'Chamber by chamber', note: 'for seeing each chamber’s committees whole: two columns, the name alone on a row', component: ChambersVariant },
    b: { title: 'One list, A to Z', note: 'for finding a committee by its subject: one table, both chambers’ rows side by side', component: FlatVariant },
    c: { title: 'By type, filters in a rail', note: 'for narrowing step by step: today’s grouping, every filter choice with its count', component: TypesVariant },
  },
  compare: ['a'],
} satisfies PrototypeDefinition
