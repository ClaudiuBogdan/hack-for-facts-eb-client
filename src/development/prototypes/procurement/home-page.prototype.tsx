import type { PrototypeDefinition } from '@/development/harness/entry'
import { HomePage } from './home/page'

/**
 * The procurement front door (`/procurement`), read live. The redesign of
 * November is `home-redesign`; this one shortens it. See
 * `docs/design/procurement/features/home-page.md`.
 */
export const prototype = {
  title: 'Procurement home page',
  spec: 'docs/design/procurement/features/home-page.md',
  variants: {
    scurt: { title: 'Scurt: each question once', component: HomePage, note: 'Buyers and sellers side by side, the largest contracts once, the terms explained at the end.' },
  },
} satisfies PrototypeDefinition
