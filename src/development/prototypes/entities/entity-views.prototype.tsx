import type { PrototypeDefinition } from '@/development/harness/entry'
import { EntityViewsPage } from './entity-views.page'

/**
 * The institution page's two new views (Întreprinderi publice, PNRR), their menu entries and their cards on the main
 * view (owner, 3 Dec, newest wins: one card per source, never mixed; stacked under „Instituții subordonate" in one
 * column at every width; a card with no data does not appear). Spec: docs/superpowers/specs/2026-12-03-entity-views-design.md.
 *
 * Deep links: `?inst=bucuresti&view=public-enterprises` (inst: sibiu, bucuresti, assmb, tribunal;
 * view: public-enterprises, pnrr; fail: enterprises, pnrr, both).
 */
export const prototype = {
  title: 'Instituția: întreprinderi publice și PNRR',
  spec: 'docs/superpowers/specs/2026-12-03-entity-views-design.md',
  variants: {
    familie: { title: 'Carduri sub „Instituții subordonate”', component: EntityViewsPage, note: 'un card pe sursă, unul sub altul; meniul și „Vezi mai mult” cu intrările noi' },
  },
} satisfies PrototypeDefinition
