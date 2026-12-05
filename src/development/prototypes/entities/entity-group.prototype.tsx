import type { PrototypeDefinition } from '@/development/harness/entry'
import { EntityGroupBanda, EntityGroupNota } from './entity-group.page'

/**
 * The group of public institutions page (`/entities/group/<CUIs>`) on real dev-API data, composed from the entity
 * page's parts. Spec: docs/superpowers/specs/2026-12-05-entity-groups-design.md.
 *
 * Deep links: `?grup=bucuresti|cluj|subordonat|gresit|unul`, `?cuis=4305857-4485391`, `&name=…`, `&year=2024`,
 * `&raport=detaliat`, `&masura=locuitor`, `&max=3`.
 */
export const prototype = {
  title: 'Grup de instituții publice',
  spec: 'docs/superpowers/specs/2026-12-05-entity-groups-design.md',
  variants: {
    nota: { title: 'Notă în spatele unui marcaj', component: EntityGroupNota, note: 'forma aprobată: fără control pentru transferuri' },
    // Superseded (owner, 5 Dec, in the client-dev-polish session): /entities/$cui gets two lines in its info card, not a
    // strip. Kept only to show what excluding the transfer codes does to the breakdown.
    banda: { title: 'Bandă cu transferuri (înlocuită)', component: EntityGroupBanda, note: 'înlocuită: pagina instituției primește două rânduri în cardul de informații' },
  },
  compare: ['nota'],
} satisfies PrototypeDefinition
