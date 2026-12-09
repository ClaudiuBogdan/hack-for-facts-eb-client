import type { PrototypeDefinition } from '@/development/harness/entry'
import { GroupByGroup, GroupsFirst, WorkingList } from './tab-grupuri.variants'

/**
 * The Grupuri tab (parliamentary groups and their members) as a list page under the shared frame. Three designs on
 * the dev API's own data; the rationale and the pictures are in the session folder (`design-tabs/grupuri/`).
 *
 *   /development/parliament/tab-grupuri?v=a   the groups first, then the list
 *   /development/parliament/tab-grupuri?v=b   the working list, with the groups as its filter
 *   /development/parliament/tab-grupuri?v=c   group by group, with the hemicycle
 */
export const prototype = {
  title: 'Parliament tab: Grupuri',
  variants: {
    a: { title: 'Groups first, then the list', note: 'for a reader who came for the groups: both chambers at a glance, then every deputy and senator with all filters in one row', component: GroupsFirst },
    b: { title: 'Working list', note: 'for a reader looking for a person: search pinned under the bar, groups beside the list as its filter (a sheet on a phone)', component: WorkingList },
    c: { title: 'Group by group', note: 'for a reader exploring a chamber: hemicycle and groups that open in place to their members; a name or a county turns it into the plain list', component: GroupByGroup },
  },
  // The section bar links here with no variant: one design then (the recommended one), not three side by side.
  compare: ['b'],
} satisfies PrototypeDefinition
