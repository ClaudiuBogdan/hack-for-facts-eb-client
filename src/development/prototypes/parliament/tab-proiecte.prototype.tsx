import type { PrototypeDefinition } from '@/development/harness/entry'
import { JournalVariant, RegisterVariant, StagesVariant } from './tab-proiecte.variants'

/**
 * The Proiecte (bills) list, designed under the shared tab frame (owner, 9 December 2026: a design per tab, then
 * the implementation). Real dev data through today's hooks; rows open today's bill page.
 *
 *   /development/parliament/tab-proiecte?v=a   register: filters beside the rows
 *   /development/parliament/tab-proiecte?v=b   journal: a year of months, rows under their day
 *   /development/parliament/tab-proiecte?v=c   by stage: the five stages with counts, then a table
 *
 * The address keeps today's keys, so a state can be shared: `q`, `billLocation`, `billType`, `from`, `to`,
 * `sortBy`, `page`, `pageSize` (and `an`, the year of the journal's month strip).
 */
export const prototype = {
  title: 'Parliament tab: Proiecte (bills)',
  variants: {
    a: { title: 'Register', note: 'filters in a rail beside compact rows, one read: for finding a bill fast', component: RegisterVariant },
    b: { title: 'Journal', note: 'a year of months as the period filter, rows under the day they last moved, with what each bill does: for following', component: JournalVariant },
    c: { title: 'By stage', note: 'the five stages with their counts as the first filter, then a sortable table: for seeing what became of bills', component: StagesVariant },
  },
  compare: ['a'],
} satisfies PrototypeDefinition
