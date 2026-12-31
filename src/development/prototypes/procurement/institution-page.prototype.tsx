import type { PrototypeDefinition } from '@/development/harness/entry'
import { InstitutionPage } from './profile/institution'

/**
 * One institution's purchases (`/procurement/institutions/$cui`), read live
 * (`&c=<key>`). See `docs/design/procurement/features/profile-pages.md`.
 */
export const prototype = {
  title: 'Institution page',
  spec: 'docs/design/procurement/features/profile-pages.md',
  variants: {
    scurt: { title: 'Scurt: fewer bands, contracts in one place', component: InstitutionPage, note: 'One-line rankings, categories cut into their firms, contracts by notice, the terms explained at the end.' },
  },
} satisfies PrototypeDefinition
