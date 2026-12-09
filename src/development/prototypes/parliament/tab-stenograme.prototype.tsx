import type { PrototypeDefinition } from '@/development/harness/entry'
import { StenogramePage } from './tab-stenograme.pages'

/**
 * The Stenograme tab in the front-door language, on the shared list frame (`TabPage`). Three designs of the same
 * tab; each keeps today's two views (sittings, interventions), every filter and every address key of
 * `/parlament/stenograme` (`view`, `an`, `camera`, `vorbitor`, `from`, `to`, `q`, `disponibilitate`).
 * Rationale and pictures: the session's `design-tabs/stenograme/` folder.
 *
 *   /development/parliament/tab-stenograme?v=a   one line per sitting, under its month
 *   /development/parliament/tab-stenograme?v=b   one row per day, a column per assembly
 *   /development/parliament/tab-stenograme?v=c   the lines, with the archive (years, then months) on the page
 */

function Lines() {
  return <StenogramePage variant="a" />
}

function Journal() {
  return <StenogramePage variant="b" />
}

function Archive() {
  return <StenogramePage variant="c" />
}

export const prototype = {
  title: 'Parliament tab: Stenograme',
  variants: {
    a: { title: 'Rows by month', note: 'one line per sitting under its month: the fastest way to the latest sittings', component: Lines },
    b: { title: 'Journal by day', note: 'one row per day, one column per assembly: who sat when, at a glance', component: Journal },
    c: { title: 'Archive on the page', note: 'years, then months, above the lines: any month of thirty years in two clicks, without signing in', component: Archive },
  },
  // The bare address (what the section bar opens) shows the recommended design.
  compare: ['c'],
} satisfies PrototypeDefinition
