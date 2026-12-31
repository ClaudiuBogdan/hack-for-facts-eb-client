import type { PrototypeDefinition } from '@/development/harness/entry'
import { FirmPage } from './profile/firm'

/**
 * One firm's sales to the state (`/procurement/suppliers/$cui`), read live
 * (`&c=<key>`): the institution page's bands with the roles swapped. See
 * `docs/design/procurement/features/profile-pages.md`.
 */
export const prototype = {
  title: 'Supplier page',
  spec: 'docs/design/procurement/features/profile-pages.md',
  variants: {
    scurt: { title: 'Scurt: fewer bands, contracts in one place', component: FirmPage, note: 'One-line rankings, categories cut into their institutions, contracts by notice with the partners beside them, the terms explained at the end.' },
  },
} satisfies PrototypeDefinition
