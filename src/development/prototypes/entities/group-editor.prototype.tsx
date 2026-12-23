import type { PrototypeDefinition } from '@/development/harness/entry'
import { GroupEditorCreate } from './group-editor.create'
import { GroupEditorEntry } from './group-editor.entry'
import { GroupEditorChange } from './group-editor.sheet'

/**
 * Create and change a group of public institutions: one editor on a draft, as a page and in a sheet over the group page,
 * and the link that leads to it. Decisions: `group-editor.RATIONALE.md`.
 *
 * Deep links: `?v=creare&cuis=4305857-4485391&name=…`, `?v=modifica&cuis=…` (or `&grup=cluj`), `?v=intrare`.
 * One variant at a time: `creare` and `modifica` read the same `?cuis=`.
 */
export const prototype = {
  title: 'Creează și modifică un grup de instituții',
  spec: 'docs/superpowers/specs/2026-12-05-entity-groups-design.md',
  variants: {
    creare: { title: 'Pagina „Grup nou”', component: GroupEditorCreate, note: 'ce ar arăta /entities/group' },
    modifica: { title: 'Panoul „Modifică grupul”', component: GroupEditorChange, note: 'același editor, peste pagina grupului' },
    intrare: { title: 'Linkul de pe /public-institutions', component: GroupEditorEntry, note: 'de văzut și la 360 px' },
  },
  compare: ['creare'],
} satisfies PrototypeDefinition
