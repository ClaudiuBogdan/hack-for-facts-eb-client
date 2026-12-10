import type { PrototypeDefinition } from '@/development/harness/entry'
import { SectionsModel } from './sections.model'

/**
 * A head of constant height on every Parliament section page, so changing the tab keeps the layout (owner,
 * 9 December 2026). Rationale: `sections.RATIONALE.md`.
 *
 *   /development/parliament/sections?v=comun      one Parliament head on all seven tabs
 *   /development/parliament/sections?v=sectiune   a head per section, in the same box
 */

function CommonHead() {
  return <SectionsModel mode="common" />
}

function HeadPerSection() {
  return <SectionsModel mode="per-section" />
}

export const prototype = {
  title: 'Parliament: one layout for all sections',
  variants: {
    comun: { title: 'One head for all tabs', note: 'the same Parliament head; a list has its own title under the bar', component: CommonHead },
    sectiune: { title: 'A head per section', note: 'title, sentence and facts change with the tab, in the same box', component: HeadPerSection },
  },
  compare: ['comun'],
} satisfies PrototypeDefinition
