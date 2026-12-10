import type { PrototypeDefinition } from '@/development/harness/entry'
import { DayDesign, RegisterDesign, TableDesign } from './tab-voturi.pages'

/**
 * The Voturi list under the shared list frame (owner, 9 December 2026: each tab designed). Rationale:
 * `agent-sessions/client-parliament-20261208/design-tabs/voturi/RATIONALE.md`.
 *
 *   /development/parliament/tab-voturi?v=a   the register: votes under their day and chamber
 *   /development/parliament/tab-voturi?v=b   the table: four counts in columns, filters beside it
 *   /development/parliament/tab-voturi?v=c   day by day: one voting day at a time
 *
 * The filters are in the address under today's keys: `q`, `chamber`, `from`, `to`, `outcome`, `tipVot`,
 * `grupVot`, `alegere`, `ordine`.
 */
export const prototype = {
  title: 'Parliament tab: Voturi',
  variants: {
    a: { title: 'Register by day', note: 'for reading what was voted lately: votes under their day and chamber, thumbs and a tally bar, chamber buttons on the page, the rest in a panel', component: RegisterDesign },
    b: { title: 'Table with filters in sight', note: 'for comparing counts: for, against, abstentions and not voting in columns, every filter in a rail beside the table (a sheet on a phone)', component: TableDesign },
    c: { title: 'Day by day', note: 'for following a sitting: one voting day at a time, whole, with the days as a row to step through and the calendar one tap away', component: DayDesign },
  },
  compare: ['a'],
} satisfies PrototypeDefinition
