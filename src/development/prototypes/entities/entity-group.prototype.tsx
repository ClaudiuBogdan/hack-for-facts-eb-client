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
    banda: { title: 'Bandă cu transferuri', component: EntityGroupBanda, note: 'copie de comparație a benzii de pe /entities/$cui' },
  },
  compare: ['nota', 'banda'],
} satisfies PrototypeDefinition
